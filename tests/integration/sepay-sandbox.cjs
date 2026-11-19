const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');

const origin = 'http://localhost:8080';
const fixturePath = 'test-results/sepay-sandbox-state.json';
const api = '/api/v1';

async function request(path, method = 'GET', body, token, key) {
  const result = await fetch(origin + path, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type':'application/json' } : {}),
      ...(token ? { Authorization:'Bearer ' + token } : {}),
      ...(key ? { 'Idempotency-Key':key } : {}),
    },
    ...(body !== undefined ? { body:JSON.stringify(body) } : {}),
    signal:AbortSignal.timeout(7000),
  });
  return { status:result.status, body:await result.json() };
}

async function poll(work, predicate, max = 10000) {
  const end = Date.now() + max;
  while (Date.now() < end) {
    const reply = await work();
    if (reply.status === 200 && predicate(reply.body.data)) return reply.body.data;
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw Error('Timed out waiting for the sandbox scenario.');
}

function localDate(offset) {
  return new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0,10);
}

async function prepare(admin, token) {
  const room = await request(api + '/admin/rooms','POST',{
    code:'SB-' + randomUUID().slice(0,10), capacity:2, basePrice:'10000',
  },admin,randomUUID());
  assert.equal(room.status,201);
  const quote = await request(api + '/quotes','POST',{
    roomId:room.body.data.id,checkIn:localDate(20),checkOut:localDate(21),guestCount:1,
  },token);
  assert.equal(quote.status,201);
  const accepted = await request(api + '/bookings','POST',{ quoteId:quote.body.data.quoteId },token,randomUUID());
  assert.equal(accepted.status,202);
  const bookingPath = accepted.body.data.statusUrl;
  const held = await poll(() => request(bookingPath,'GET',undefined,token),data => data.state === 'AWAITING_PAYMENT');
  const payment = await request(bookingPath + '/pay','POST',undefined,token,randomUUID());
  assert.equal(payment.status,202);
  const paymentPath = payment.body.data.statusUrl;
  const ready = await poll(() => request(paymentPath,'GET',undefined,token),data => Boolean(data.instruction));
  assert.ok(ready.instruction.qrUrl, 'A sandbox QR URL is required.');
  const { amount, paymentCode } = ready.instruction;
  const fixture = { bookingPath,paymentPath,amount,paymentCode,reservationId:held.reservationId };
  mkdirSync('test-results', { recursive: true });
  writeFileSync(fixturePath,JSON.stringify(fixture) + '\n',{ mode:0o600 });
  console.log(JSON.stringify({ paymentCode, amount }));
}

async function run() {
  const operation = process.argv[2] ?? 'prepare';
  if (!['prepare', 'check', 'report', 'watch'].includes(operation)) throw Error('Use prepare, check, report, or watch.');
  let tokens;
  try {
    if (process.stdin.isTTY) throw Error();
    tokens = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    throw Error('Pass the access tokens as JSON on stdin.');
  }
  const token = tokens?.customerToken;
  if (typeof token !== 'string' || !token) throw Error('The Customer access token is required.');
  if (operation === 'prepare') {
    const admin = tokens?.adminToken;
    if (typeof admin !== 'string' || !admin) throw Error('The Admin access token is required for prepare.');
    return prepare(admin, token);
  }
  const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'));
  if (operation === 'check') {
    const checked = await request(fixture.paymentPath + '/check','POST',{},token,randomUUID());
    assert.equal(checked.status,202,checked.body.error?.code);
    console.log(JSON.stringify({ reconcile:checked.body.data.state }));
    return;
  }
  if (operation === 'report' || operation === 'watch') {
    const read = () => request(fixture.bookingPath,'GET',undefined,token);
    const target = process.argv[3];
    const result = operation === 'watch' ? await poll(read,value => target === 'REFUNDED'
      ? value.financialSummary.refunds?.some(item => item.state === 'SUCCEEDED')
      : value.state === target,45000) : undefined;
    const response = result ? { status:200,body:{ data:result } } : await read();
    assert.equal(response.status,200);
    const data = response.body.data;
    console.log(JSON.stringify({
      state:data.state, reason:data.reasonCode, allocation:Boolean(data.financialSummary.allocationId),
      refunds:(data.financialSummary.refunds ?? []).map(item => item.state),
    }));
    return;
  }
}

run().catch(error => { console.error(error.message); process.exitCode=1; });

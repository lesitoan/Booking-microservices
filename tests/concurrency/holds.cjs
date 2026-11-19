const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createTestAdmin } = require('../support/test-admin.cjs');

const origin = 'http://localhost:18080';
const root = origin + '/api/v1';
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

async function request(path, { token, method = 'GET', body, key } = {}) {
  const response = await fetch(root + path, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, payload: await response.json() };
}

async function login(email, password) {
  const reply = await request('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(reply.status, 200);
  return reply.payload.data.accessToken;
}

function dateAfter(days) {
  const local = new Date(Date.now() + 7 * 3600000);
  local.setUTCDate(local.getUTCDate() + days);
  return local.toISOString().slice(0, 10);
}

async function customers() {
  const tokens = [];
  const password = randomUUID();
  for (let i = 0; i < 100; i += 10) {
    const batch = await Promise.all(Array.from({ length: 10 }, async () => {
      const email = randomUUID() + '@example.test';
      const created = await request('/auth/register', { method: 'POST', body: { email, password, displayName: 'Concurrency Customer' } });
      assert.equal(created.status, 201);
      return login(email, password);
    }));
    tokens.push(...batch);
  }
  assert.equal(new Set(tokens).size, 100);
  return tokens;
}

function inventoryEvidence(id) {
  const script = `
const { Pool } = require('pg');
const pool = new Pool({connectionString: process.env.INVENTORY_DATABASE_URL});
const query = "SELECT check_in::text, count(*)::int FROM reservations WHERE room_id=$1 AND state='HELD' GROUP BY check_in ORDER BY check_in";
pool.query(query,[process.argv[1]]).then(r=>console.log(JSON.stringify(r.rows))).catch(()=>{process.exitCode=1;}).finally(()=>pool.end());
`;
  return JSON.parse(execFileSync('docker', ['compose', '--env-file', 'config/test/.env', 'exec', '-T', '--index', '1', 'inventory', 'node', '-e', script, id], { encoding: 'utf8' }));
}

async function run() {
  if (process.env.APP_PROFILE !== 'test') throw Error('An isolated test profile is required.');
  const rounds = 20;
  const account = createTestAdmin();
  const admin = await login(account.email, account.password);
  const testRoom = await request('/admin/rooms', {
    token: admin, method: 'POST', key: randomUUID(),
    body: { code: 'C-' + randomUUID().slice(0, 12), capacity: 1, basePrice: '500000' },
  });
  assert.equal(testRoom.status, 201);
  const roomId = testRoom.payload.data.id;
  const tokens = await customers();
  const timings = [];
  for (let round = 0; round < rounds; round++) {
    const checkIn = dateAfter(90 + round);
    const checkOut = dateAfter(91 + round);
    const quotes = await Promise.all(tokens.map(async token => {
      const result = await request('/quotes', { token, method: 'POST', body: { roomId, checkIn, checkOut, guestCount: 1 } });
      assert.equal(result.status, 201, result.payload.error?.code);
      return { token, quoteId: result.payload.data.quoteId };
    }));
    const started = Date.now();
    let pending = await Promise.all(quotes.map(async ({ token, quoteId }) => {
      const result = await request('/bookings', { token, method: 'POST', body: { quoteId }, key: randomUUID() });
      assert.equal(result.status, 202, result.payload.error?.code);
      return { token, id: result.payload.data.bookingId };
    }));
    const final = [];
    while (pending.length && Date.now() - started < 15000) {
      await delay(450);
      const reads = await Promise.all(pending.map(async entry => {
        const result = await request('/bookings/' + entry.id, { token: entry.token });
        assert.equal(result.status, 200, result.payload.error?.code);
        const state = result.payload.data.state;
        return ['AWAITING_PAYMENT', 'FAILED'].includes(state) ? { final: result.payload.data } : { pending: entry };
      }));
      pending = reads.flatMap(result => result.pending ? [result.pending] : []);
      final.push(...reads.flatMap(result => result.final ? [result.final] : []));
    }
    assert.equal(pending.length, 0);
    assert.equal(final.length, tokens.length);
    assert.equal(final.filter(item => item.state === 'AWAITING_PAYMENT').length, 1);
    assert.equal(final.filter(item => item.state === 'FAILED' && item.reasonCode === 'ROOM_UNAVAILABLE').length, 99);
    timings.push(Date.now() - started);
    console.log('Round ' + (round + 1) + ' / ' + rounds + ': 1 hold / 99 rejected (' + timings.at(-1) + ' ms)');
  }
  assert.deepEqual(inventoryEvidence(roomId), Array.from({ length: rounds }, (_, index) => ({
    check_in: dateAfter(90 + index), count: 1,
  })));
  console.log('Inventory database: one HELD reservation per round. Max round ' + Math.max(...timings) + ' ms.');
}

run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

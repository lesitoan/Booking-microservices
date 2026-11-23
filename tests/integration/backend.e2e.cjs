const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { createTestAdmin } = require('../support/test-admin.cjs');

const testEnv = 'config/test/.env';
const base = process.env.TEST_GATEWAY_URL || 'http://localhost:18080';
const origin = new URL(base).origin;
const api = '/api/v1';
const password = randomUUID();

async function request(method, path, { body, token, cookie, headers = {} } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      // Docker helpers block the client event loop; avoid reusing sockets closed while it is blocked.
      Connection: 'close',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, headers: response.headers, body: await response.json() };
}

function cookie(result) {
  const value = result.headers.getSetCookie()[0];
  assert.match(value, /HttpOnly/i);
  assert.match(value, /SameSite=Strict/i);
  assert.match(value, /Path=\/api\/v1\/auth/i);
  return value.split(';', 1)[0];
}

test('Gateway readiness and allowlist', async () => {
  const ready = await request('GET', '/health/ready');
  assert.equal(ready.status, 200);
  assert.equal(ready.body.status, 'UP');
  assert.equal((await request('POST', '/internal/v1/identity/service-tokens', { body: {} })).status, 404);
  assert.equal((await request('GET', '/api/v1/identity/health/live')).status, 404);
  const correlationId = randomUUID();
  const unauthenticated = await request('GET', api + '/auth/me', { headers: {
    'X-Correlation-Id': correlationId,
    'X-User-Id': randomUUID(),
    'X-User-Role': 'ADMIN',
  } });
  assert.equal(unauthenticated.status, 401);
  assert.equal(unauthenticated.body.correlationId, correlationId);
  assert.equal(unauthenticated.headers.get('X-Correlation-Id'), correlationId);
});

test('Identity normalizes registration, authenticates and revokes refresh per family', async () => {
  const email = randomUUID() + '@example.test';
  const first = await request('POST', api + '/auth/register', { body: {
    email: ' ' + email.toUpperCase() + ' ', displayName: 'Test Customer', password,
  } });
  assert.equal(first.status, 201);
  assert.equal(first.body.data.email, email);
  assert.equal(first.body.data.role, 'CUSTOMER');
  assert.equal(first.headers.getSetCookie().length, 0);
  const duplicate = await request('POST', api + '/auth/register', { body: { email, displayName: 'Duplicate', password } });
  assert.equal(duplicate.status, 409);
  const invalidRole = await request('POST', api + '/auth/register', { body: { email, displayName: 'Invalid', password, role: 'ADMIN' } });
  assert.equal(invalidRole.status, 422);
  const wrong = await request('POST', api + '/auth/login', { body: { email, password: 'invalid-password' } });
  assert.equal(wrong.status, 401);

  const login = await request('POST', api + '/auth/login', { body: { email, password } });
  const independentLogin = await request('POST', api + '/auth/login', { body: { email, password } });
  assert.equal(login.status, 200);
  assert.equal(login.body.data.expiresIn, 900);
  assert.equal('refreshToken' in login.body.data, false);
  const me = await request('GET', api + '/auth/me', { token: login.body.data.accessToken, headers: { 'X-User-Role': 'ADMIN' } });
  assert.equal(me.status, 200);
  assert.deepEqual(me.body.data, first.body.data);
  assert.equal((await request('GET', api + '/auth/me', { token: 'invalid' })).status, 401);
  const jwks = await request('GET', api + '/auth/.well-known/jwks.json');
  assert.equal(jwks.status, 200);
  assert.equal(jwks.body.keys[0].alg, 'RS256');
  assert.equal('d' in jwks.body.keys[0], false);

  const oldCookie = cookie(login);
  assert.equal((await request('POST', api + '/auth/refresh', { cookie: oldCookie })).status, 403);
  const refresh = () => request('POST', api + '/auth/refresh', { cookie: oldCookie, headers: { Origin: origin } });
  const raced = await Promise.all([refresh(), refresh()]);
  assert.deepEqual(raced.map(result => result.status).sort(), [200, 401]);
  const newCookie = cookie(raced.find(result => result.status === 200));
  assert.notEqual(newCookie, oldCookie);
  assert.equal((await request('POST', api + '/auth/refresh', { cookie: newCookie, headers: { Origin: origin } })).status, 401);

  const other = await request('POST', api + '/auth/refresh', { cookie: cookie(independentLogin), headers: { Origin: origin } });
  assert.equal(other.status, 200);
  const otherCookie = cookie(other);
  const logout = await request('POST', api + '/auth/logout', { cookie: otherCookie, headers: { Origin: origin } });
  assert.equal(logout.status, 200);
  assert.equal(logout.body.data.loggedOut, true);
  assert.equal((await request('POST', api + '/auth/refresh', { cookie: otherCookie, headers: { Origin: origin } })).status, 401);
});


function dateAfter(days) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day + days)).toISOString().slice(0, 10);
}

let adminAccount;
let customerAccount;

async function registerTestCustomer() {
  const account = { email: randomUUID() + '@example.test', password: randomUUID() };
  const registered = await request('POST', api + '/auth/register', { body: { ...account, displayName: 'Test Customer' } });
  assert.equal(registered.status, 201);
  return account;
}

async function loginAs(role) {
  const account = role === 'ADMIN' ? (adminAccount ??= createTestAdmin()) : await (customerAccount ??= registerTestCustomer());
  const login = await request('POST', api + '/auth/login', { body: account });
  assert.equal(login.status, 200);
  return login.body.data.accessToken;
}

test('Catalog applies version guards and snapshots nightly prices before later changes', async () => {
  const admin = await loginAs('ADMIN');
  const customer = await loginAs('CUSTOMER');
  const checkIn = dateAfter(20);
  const checkOut = dateAfter(22);
  const room = { code: 'T-' + randomUUID().slice(0, 12), capacity: 2, basePrice: '450000' };
  const key = randomUUID();
  const create = (token, body, idempotencyKey) => request('POST', api + '/admin/rooms', {
    token, body, headers: { 'Idempotency-Key': idempotencyKey },
  });
  assert.equal((await create(customer, room, key)).status, 403);
  const first = await create(admin, room, key);
  assert.equal(first.status, 201);
  assert.deepEqual((await create(admin, room, key)).body, first.body);
  assert.equal((await create(admin, { ...room, capacity: 3 }, key)).body.error.code, 'IDEMPOTENCY_CONFLICT');
  assert.equal((await create(admin, room, randomUUID())).body.error.code, 'ROOM_CODE_EXISTS');

  const roomId = first.body.data.id;
  const prices = api + '/admin/rooms/' + roomId + '/prices';
  const range = { fromDate: checkIn, toDate: dateAfter(21), amount: '550000' };
  assert.equal((await request('PUT', prices, { token: admin, body: range })).status, 428);
  const priced = await request('PUT', prices, { token: admin, body: range, headers: { 'If-Match': '"1"' } });
  assert.equal(priced.status, 200);
  assert.equal(priced.body.data.affectedDays, 1);
  assert.equal(priced.body.data.version, 2);
  assert.equal((await request('PUT', prices, { token: admin, body: range, headers: { 'If-Match': '"1"' } })).status, 409);
  const search = await request('GET', api + '/rooms?checkIn=' + checkIn + '&checkOut=' + checkOut + '&guestCount=2');
  assert.equal(search.status, 200);
  assert.ok(search.body.data.availabilityCheckedAt);
  assert.equal((await request('GET', api + '/rooms?checkIn=' + checkIn)).status, 422);

  const quote = body => request('POST', api + '/quotes', { body, token: customer });
  const form = { roomId, checkIn, checkOut, guestCount: 2 };
  assert.equal((await quote({ ...form, guestCount: 3 })).body.error.code, 'CAPACITY_EXCEEDED');
  assert.equal((await quote({ ...form, checkOut: checkIn })).body.error.code, 'INVALID_STAY');
  assert.equal((await quote({ ...form, amount: '1' })).status, 422);
  const old = await quote(form);
  assert.equal(old.status, 201);
  assert.equal(old.body.data.availabilityGuaranteed, false);
  assert.deepEqual(old.body.data.nightlyPrices.map(entry => entry.amount), ['550000', '450000']);
  assert.equal(old.body.data.totalAmount, '1000000');

  const changed = await request('PATCH', api + '/admin/rooms/' + roomId, {
    token: admin, body: { basePrice: '650000' }, headers: { 'If-Match': '"2"' },
  });
  assert.equal(changed.status, 200);
  const next = await quote(form);
  assert.equal(next.status, 201);
  assert.equal(next.body.data.totalAmount, '1200000');
  assert.notEqual(next.body.data.quoteId, old.body.data.quoteId);
  const deleted = await request('DELETE', prices + '?fromDate=' + range.fromDate + '&toDate=' + range.toDate, {
    token: admin, headers: { 'If-Match': '"3"' },
  });
  assert.equal(deleted.status, 200);
  assert.deepEqual(deleted.body.data.overrides, []);
  const repriced = await request('PUT', prices, { token: admin, body: range, headers: { 'If-Match': '"4"' } });
  assert.equal(repriced.status, 200);
  const roomPath = api + '/admin/rooms/' + roomId;
  const changeStatus = (action, { token = admin, version, key = randomUUID() } = {}) =>
    request('POST', roomPath + '/' + action, {
      token,
      headers: { 'Idempotency-Key': key, ...(version === undefined ? {} : { 'If-Match': '"' + version + '"' }) },
    });
  const archived = await changeStatus('archive', { version: 5 });
  assert.equal(archived.status, 200);
  assert.equal(archived.body.data.active, false);
  assert.equal(archived.body.data.version, 6);
  assert.equal((await request('GET', api + '/rooms/' + roomId)).status, 404);
  assert.equal((await quote(form)).body.error.code, 'ROOM_INACTIVE');

  assert.equal((await changeStatus('restore', { token: customer, version: 6 })).status, 403);
  assert.equal((await changeStatus('restore')).status, 428);
  assert.equal((await changeStatus('restore', { version: 5 })).body.error.code, 'VERSION_CONFLICT');
  const restoreKey = randomUUID();
  const restored = await changeStatus('restore', { version: 6, key: restoreKey });
  assert.equal(restored.status, 200);
  assert.deepEqual(restored.body.data, { ...archived.body.data, active: true, version: 7 });
  const replay = await changeStatus('restore', { version: 6, key: restoreKey });
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.body.data, restored.body.data);
  const stillActive = await changeStatus('restore', { version: 7 });
  assert.equal(stillActive.status, 200);
  assert.deepEqual(stillActive.body.data, restored.body.data);
  assert.equal((await request('GET', api + '/rooms/' + roomId)).status, 200);
  const restoredQuote = await quote(form);
  assert.equal(restoredQuote.status, 201);
  assert.deepEqual(restoredQuote.body.data.nightlyPrices.map(entry => entry.amount), ['550000', '650000']);
});

test('Pausing the property prevents new quotes and preserves public metadata', async () => {
  const admin = await loginAs('ADMIN');
  const customer = await loginAs('CUSTOMER');
  const path = api + '/admin/property';
  const current = await request('GET', path, { token: admin });
  assert.equal(current.status, 200);
  let version = current.body.data.version;
  try {
    const paused = await request('PATCH', path, { token: admin, body: { acceptingBookings: false }, headers: { 'If-Match': '"' + version + '"' } });
    assert.equal(paused.status, 200);
    version = paused.body.data.version;
    assert.equal((await request('GET', api + '/property')).body.data.acceptingBookings, false);
    const result = await request('POST', api + '/quotes', { token: customer, body: {
      roomId: '3c74ac00-65ba-4982-9ed7-cad3eaa11001', checkIn: dateAfter(10), checkOut: dateAfter(11), guestCount: 1,
    } });
    assert.equal(result.status, 409);
    assert.equal(result.body.error.code, 'PROPERTY_NOT_ACCEPTING_BOOKINGS');
  } finally {
    const restored = await request('PATCH', path, { token: admin, body: { acceptingBookings: current.body.data.acceptingBookings }, headers: { 'If-Match': '"' + version + '"' } });
    assert.equal(restored.status, 200);
  }
});


async function pollBooking(path, states, timeout = 8000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await path();
    assert.equal(result.status, 200);
    if (states.includes(result.body.data.state)) return result.body.data;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.fail('Booking did not reach ' + states.join(' or '));
}

test('Booking protects a date interval while allowing adjacent dates and another room', async () => {
  const admin = await loginAs('ADMIN');
  const customer = await loginAs('CUSTOMER');
  const quoteFor = (roomId, checkIn, checkOut) => request('POST', api + '/quotes', {
    token: customer, body: { roomId, checkIn, checkOut, guestCount: 1 },
  });
  const addRoom = async () => {
    const result = await request('POST', api + '/admin/rooms', {
      token: admin, body: { code: 'B-' + randomUUID().slice(0, 12), capacity: 2, basePrice: '550000' },
      headers: { 'Idempotency-Key': randomUUID() },
    });
    assert.equal(result.status, 201);
    return result.body.data.id;
  };
  const [roomId, otherRoomId] = await Promise.all([addRoom(), addRoom()]);
  const checkIn = dateAfter(41);
  const checkOut = dateAfter(43);
  const quoteReplies = await Promise.all([
    quoteFor(roomId, checkIn, checkOut), quoteFor(roomId, checkIn, checkOut),
    quoteFor(roomId, checkOut, dateAfter(44)), quoteFor(otherRoomId, checkIn, checkOut),
  ]);
  for (const entry of quoteReplies) assert.equal(entry.status, 201);
  const quoteIds = quoteReplies.map(entry => entry.body.data.quoteId);
  const update = await request('PATCH', api + '/admin/rooms/' + roomId, {
    token: admin, body: { basePrice: '999000' }, headers: { 'If-Match': '"1"' },
  });
  assert.equal(update.status, 200);

  const book = (quoteId, key) => request('POST', api + '/bookings', {
    token: customer, body: { quoteId }, headers: { 'Idempotency-Key': key },
  });
  const keys = quoteIds.map(() => randomUUID());
  const accepted = await Promise.all(quoteIds.map((id, index) => book(id, keys[index])));
  for (const entry of accepted) assert.equal(entry.status, 202, entry.body.error?.code);
  const replay = await book(quoteIds[0], keys[0]);
  assert.deepEqual(replay.body, accepted[0].body);
  assert.equal((await book(quoteIds[1], keys[0])).body.error.code, 'IDEMPOTENCY_CONFLICT');
  assert.equal((await book(quoteIds[0], randomUUID())).body.error.code, 'QUOTE_ALREADY_USED');

  const states = await Promise.all(accepted.map(entry => pollBooking(
    () => request('GET', entry.body.data.statusUrl, { token: customer }), ['AWAITING_PAYMENT', 'FAILED'],
  )));
  assert.deepEqual(states.slice(0, 2).map(item => item.state).sort(), ['AWAITING_PAYMENT', 'FAILED']);
  assert.deepEqual(states.slice(2).map(item => item.state), ['AWAITING_PAYMENT', 'AWAITING_PAYMENT']);
  assert.equal(states.find(item => item.state === 'FAILED').reasonCode, 'ROOM_UNAVAILABLE');
  const winner = states.slice(0, 2).find(item => item.state === 'AWAITING_PAYMENT');
  assert.equal(winner.snapshot.totalAmount, '1100000');
  assert.equal(winner.snapshot.roomId, roomId);
  const timeLeft = Date.parse(winner.holdExpiresAt) - Date.now();
  assert.ok(timeLeft > 580000 && timeLeft <= 600000);

  const search = await request('GET', api + '/rooms?checkIn=' + checkIn + '&checkOut=' + checkOut);
  assert.equal(search.status, 200);
  assert.ok(search.body.data.rooms.every(room => room.id !== roomId && room.id !== otherRoomId));
  const archive = await request('POST', api + '/admin/rooms/' + roomId + '/archive', {
    token: admin, headers: { 'If-Match': '"2"', 'Idempotency-Key': randomUUID() },
  });
  assert.equal(archive.status, 409);
  assert.equal(archive.body.error.code, 'ACTIVE_RESERVATIONS_EXIST');

  const email = randomUUID() + '@example.test';
  await request('POST', api + '/auth/register', { body: { email, displayName: 'Other customer', password } });
  const other = await request('POST', api + '/auth/login', { body: { email, password } });
  assert.equal((await request('GET', api + '/bookings/' + winner.bookingId, { token: other.body.data.accessToken })).status, 404);
  assert.equal((await request('GET', api + '/bookings/' + winner.bookingId, { token: admin })).status, 200);
  assert.equal((await request('GET', api + '/bookings', { token: admin })).status, 403);

  const list = await request('GET', api + '/bookings?state=AWAITING_PAYMENT', { token: customer });
  assert.equal(list.status, 200);
  assert.ok(list.body.meta.total >= 3);
  assert.ok(list.body.data.every(item => item.state === 'AWAITING_PAYMENT'));
});


async function createTestBooking(principal) {
  const admin = await loginAs('ADMIN');
  const customer = principal ?? await loginAs('CUSTOMER');
  const room = await request('POST', api + '/admin/rooms', {
    token: admin, body: { code: 'P-' + randomUUID().slice(0, 12), capacity: 2, basePrice: '550000' },
    headers: { 'Idempotency-Key': randomUUID() },
  });
  assert.equal(room.status, 201);
  const quote = await request('POST', api + '/quotes', {
    token: customer, body: { roomId: room.body.data.id, checkIn: dateAfter(51), checkOut: dateAfter(52), guestCount: 1 },
  });
  assert.equal(quote.status, 201);
  const correlationId = randomUUID();
  const started = performance.now();
  const made = await request('POST', api + '/bookings', {
    token: customer, body: { quoteId: quote.body.data.quoteId },
    headers: { 'Idempotency-Key': randomUUID(), 'X-Correlation-Id': correlationId },
  });
  const mutationMs = performance.now() - started;
  assert.equal(made.status, 202);
  const { statusUrl } = made.body.data;
  const read = () => request('GET', statusUrl, { token: customer });
  await pollBooking(read, ['AWAITING_PAYMENT']);
  const mutate = (action, key = randomUUID()) => request('POST', statusUrl + '/' + action, {
    token: customer, headers: { 'Idempotency-Key': key },
  });
  return { admin, customer, read, mutate, roomId: room.body.data.id, statusUrl, mutationMs, correlationId };
}

let fixtureSequence = Date.now() * 1000;
function sandboxFixture(instruction, changes = {}) {
  const local = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
  return { id: ++fixtureSequence, gateway: 'Test Bank',
    transactionDate: local, accountNumber: '9999999999', transferType: 'in', transferAmount: Number(instruction.amount),
    code: instruction.paymentCode, content: instruction.paymentCode, referenceCode: randomUUID(), ...changes };
}

const webhook = (body, key = process.env.TEST_WEBHOOK_KEY) => request('POST', '/webhooks/sepay', {
  body, headers: { Authorization: 'Apikey ' + key },
});

async function waitForPayment(url, token) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const result = await request('GET', url, { token });
    if (result.status === 200 && result.body.data.instruction) return result.body.data;
    assert.ok([404, 200].includes(result.status), 'Unexpected payment status ' + result.status);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.fail('Payment instruction was not prepared');
}

test('Payment webhook allocates once and booking confirms through Inventory', async () => {
  const booking = await createTestBooking();
  const payKey = randomUUID();
  const accepted = await booking.mutate('pay', payKey);
  assert.equal(accepted.status, 202);
  const paymentUrl = accepted.body.data.statusUrl;
  assert.deepEqual((await booking.mutate('pay', payKey)).body, accepted.body);
  assert.equal((await booking.mutate('pay')).body.data.attemptId, accepted.body.data.attemptId);
  assert.equal((await booking.mutate('cancel')).status, 409);
  assert.equal((await request('GET', paymentUrl)).status, 401);
  const payment = await waitForPayment(paymentUrl, booking.customer);
  assert.equal(payment.currency, 'VND');
  assert.match(payment.instruction.paymentCode, /^BK\d{8}$/);
  assert.equal(payment.instruction.amount, '550000');
  assert.equal((await webhook(sandboxFixture(payment.instruction), 'incorrect')).status, 401);

  for (const changes of [{ transferType: 'out' }, { code: null }, { transferAmount: 1 }, { accountNumber: '43210000' }]) {
    const result = await webhook(sandboxFixture(payment.instruction, changes));
    assert.equal(result.status, 201);
    assert.equal(result.body.success, false);
  }
  assert.equal((await booking.read()).body.data.state, 'PAYMENT_PROCESSING');
  const legitimate = sandboxFixture(payment.instruction);
  const second = sandboxFixture(payment.instruction, { id: legitimate.id + 10000 });
  const results = await Promise.all([webhook(legitimate), webhook(legitimate), webhook(second)]);
  assert.deepEqual(results.map(result => result.status), [201, 201, 201]);
  assert.equal(results[0].body.success, results[1].body.success);
  assert.notEqual(results[0].body.success, results[2].body.success);
  const confirmed = await pollBooking(booking.read, ['CONFIRMED']);
  assert.ok(confirmed.confirmedAt);
  assert.ok(confirmed.financialSummary.allocationId);
  const overview = await request('GET', paymentUrl, { token: booking.customer });
  assert.equal(overview.status, 200);
  assert.equal(overview.body.data.state, 'RECEIVED');
  assert.equal(overview.body.data.instruction, null);
  assert.ok(overview.body.data.financialSummary.reviews.some(item => item.reason === 'EXTRA_PAYMENT'));
  const calendar = await request('GET', api + '/admin/rooms/' + booking.roomId + '/calendar?fromDate=' + dateAfter(51) + '&toDate=' + dateAfter(52), {
    token: booking.admin,
  });
  assert.equal(calendar.status, 200);
  assert.deepEqual(calendar.body.data.reservations.map(item => item.state), ['CONFIRMED']);
  assert.equal((await webhook(legitimate)).body.success, results[0].body.success);
  execFileSync('docker',['compose','--env-file',testEnv,'restart','-t','1','payment'],{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],
  });
  await retryReading(()=>request('GET','/health/ready'),entry=>entry.status===200,12000);
  assert.equal((await webhook(legitimate)).body.success,results[0].body.success);
  assert.equal(queryWorker('payment','SELECT count(*)::int AS allocations FROM receipt_allocations WHERE attempt_id=$1',payment.attemptId).allocations,1);
});

test('Cancellation and payment serialize on the same booking', async () => {
  const booking = await createTestBooking();
  const key = randomUUID();
  const cancelled = await booking.mutate('cancel', key);
  assert.equal(cancelled.status, 202);
  const invalid = await booking.mutate('pay');
  assert.equal(invalid.status, 409);
  assert.deepEqual((await booking.mutate('cancel', key)).body, cancelled.body);
  const final = await pollBooking(booking.read, ['CANCELLED']);
  assert.equal(final.reasonCode, 'CUSTOMER_CANCELLED');
  const calendar = await request('GET', api + '/admin/rooms/' + booking.roomId + '/calendar?fromDate=' + dateAfter(51) + '&toDate=' + dateAfter(52), {
    token: booking.admin,
  });
  assert.equal(calendar.status, 200);
  assert.deepEqual(calendar.body.data.reservations.map(item => item.state), ['RELEASED']);
});


const { execFileSync } = require('node:child_process');
function container(service, script, ...args) {
  assert.equal(process.env.APP_PROFILE, 'test');
  return execFileSync('docker', ['compose', '--env-file', testEnv, 'exec', '-T', service,
    'node', '-e', script, ...args], { encoding: 'utf8' }).trim();
}

function paymentFixture(path, json = {}) {
  return Number(container('payment', `
fetch('http://localhost:3000' + process.argv[1], {
  method:'POST', headers:{ Authorization:'Apikey '+process.env.TEST_WEBHOOK_KEY,'Content-Type':'application/json' },
  body:process.argv[2]
}).then(async r=>{ await r.body.cancel(); console.log(r.status); }).catch(()=>{process.exitCode=1;});
`, path, JSON.stringify(json)));
}

test('A deterministic decline compensates both services and frees the room', async () => {
  const booking = await createTestBooking();
  const paid = await booking.mutate('pay');
  const instruction = await waitForPayment(paid.body.data.statusUrl, booking.customer);
  assert.ok(instruction.instruction);
  const testRoute = '/test/v1/payment/attempts/' + instruction.attemptId + '/decline';
  assert.equal((await request('POST', testRoute, { body: {} })).status, 404);
  assert.equal(paymentFixture(testRoute), 202);
  const closed = await pollBooking(booking.read, ['CANCELLED']);
  assert.equal(closed.reasonCode, 'PAYMENT_DECLINED');
  const calendars = await request('GET', api + '/admin/rooms/' + booking.roomId +
    '/calendar?fromDate=' + dateAfter(51) + '&toDate=' + dateAfter(52), { token: booking.admin });
  assert.deepEqual(calendars.body.data.reservations.map(item => item.state), ['RELEASED']);
  const sagas = await request('GET', api + '/admin/sagas?state=COMPENSATED', { token: booking.admin });
  assert.equal(sagas.status, 200);
  const saga = sagas.body.data.find(item => item.bookingId === closed.bookingId);
  assert.ok(saga);
  const timeline = await request('GET', api + '/admin/sagas/' + saga.sagaId, { token: booking.admin });
  assert.equal(timeline.status, 200);
  const events = timeline.body.data.timeline.map(row => row.kind);
  assert.ok(events.indexOf('PaymentDeclined.v1') < events.indexOf('ReleaseReservation.v1'));
  assert.ok(events.includes('ReservationClosed.v1'));
  assert.ok(events.includes('PaymentAttemptClosed.v1'));
  const quote = await request('POST', api + '/quotes', {
    token: booking.customer, body: { roomId: booking.roomId, checkIn: dateAfter(51), checkOut: dateAfter(52), guestCount: 1 },
  });
  assert.equal(quote.status, 201);
});

test('Late receipt reconciles and refunds once despite losing the first provider response', { timeout: 60000 }, async () => {
  const booking = await createTestBooking();
  const pay = await booking.mutate('pay');
  const attempt = await waitForPayment(pay.body.data.statusUrl, booking.customer);
  const held = (await booking.read()).body.data;
  assert.equal(container('inventory', `
const { Pool }=require('pg');
const pool=new Pool({connectionString:process.env.INVENTORY_DATABASE_URL});
pool.query("UPDATE reservations SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1 AND state='HELD'",[process.argv[1]])
  .then(r=>console.log(r.rowCount)).catch(()=>{process.exitCode=1;}).finally(()=>pool.end());
`, held.reservationId), '1');
  const closed = await pollBooking(booking.read, ['CANCELLED']);
  assert.equal(closed.reasonCode, 'HOLD_EXPIRED');
  const transfer = sandboxFixture(attempt.instruction);
  const outcome = await webhook(transfer);
  assert.equal(outcome.status, 201);
  assert.equal(outcome.body.success, false);
  await pollBooking(booking.read, ['REFUND_PENDING']);
  const fixtureId = randomUUID();
  assert.equal(paymentFixture('/test/v1/payment/transactions', { fixtureId, transfer, refundOutcome: 'timeout-after-submit' }), 201);
  const check = () => request('POST', pay.body.data.statusUrl + '/check', {
    token: booking.customer, headers: { 'Idempotency-Key': randomUUID() },
  });
  const first = await check();
  assert.equal(first.status, 202);
  assert.equal((await check()).body.data.jobId, first.body.data.jobId);
  await retryReading(() => queryWorker('payment',
    "SELECT p.state,p.tries FROM payment_refunds p JOIN receipts r ON r.id=p.receipt_id WHERE r.api_transaction_id=$1",
    fixtureId), state => state?.state === 'UNKNOWN' && state.tries === 1,15000);
  execFileSync('docker',['compose','--env-file',testEnv,'restart','-t','1','payment'],{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],
  });
  const final = await retryReading(booking.read, outcome => outcome.body.data?.state === 'CANCELLED',36000);
  assert.equal(final.body.data.confirmedAt, null);
  const refunds = await request('GET', api + '/admin/payments/refunds?state=SUCCEEDED', { token: booking.admin });
  assert.equal(refunds.status, 200);
  const refund = refunds.body.data.find(item => item.bookingId === closed.bookingId);
  assert.ok(refund);
  const receipt = await request('GET', api + '/admin/payments/receipts/' + refund.receiptId, { token: booking.admin });
  assert.equal(receipt.status, 200);
  assert.equal(receipt.body.data.mappingState, 'MAPPED');
  assert.deepEqual(receipt.body.data.aliases.map(alias => alias.namespace).sort(), ['API', 'WEBHOOK']);
  assert.equal(receipt.body.data.refund.state, 'SUCCEEDED');
  const inspected = container('payment', `
const { Pool }=require('pg');
const pool=new Pool({connectionString:process.env.PAYMENT_DATABASE_URL});
pool.query('SELECT count(*)::int AS rows,max(calls) AS calls FROM test_provider_refunds WHERE transaction_id=$1',[process.argv[1]])
  .then(r=>console.log(JSON.stringify(r.rows[0]))).catch(()=>{process.exitCode=1;}).finally(()=>pool.end());
`, fixtureId);
  assert.deepEqual(JSON.parse(inspected), { rows: 1, calls: 2 });
  assert.equal((await webhook(transfer)).body.success, false);
});


function armFault(service, point, type, bookingId, remaining = 1) {
  return container(service, `
const db = new (require('pg').Pool)({connectionString:process.env[process.argv[1].toUpperCase()+'_DATABASE_URL']});
db.query('INSERT INTO test_runtime_faults(point,message_type,booking_id,remaining) VALUES ($1,$2,$3,$4)',process.argv.slice(2))
 .then(r=>console.log(r.rowCount)).catch(error=>{console.error(error.code);process.exitCode=1;}).finally(()=>db.end());
`, service, point, type, bookingId, String(remaining));
}

function queryWorker(service, sql, ...params) {
  return JSON.parse(container(service, `
const db = new (require('pg').Pool)({connectionString:process.env[process.argv[1].toUpperCase()+'_DATABASE_URL']});
db.query(process.argv[2],process.argv.slice(3)).then(r=>console.log(JSON.stringify(r.rows[0])))
  .catch(e=>{console.error(e.code);process.exitCode=1;}).finally(()=>db.end());
`, service, sql, ...params));
}

async function retryReading(read, expected, max = 20000) {
  const deadline = Date.now() + max;
  while (Date.now() < deadline) {
    try {
      const value = await read();
      if (expected(value)) return value;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.fail('Timed out waiting for recovery evidence');
}

test('Restart after publisher confirm and after consumer commit remains idempotent', { timeout: 40000 }, async () => {
  const booking = await createTestBooking();
  const bookingId = (await booking.read()).body.data.bookingId;
  assert.equal(armFault('booking','AFTER_PUBLISH_CONFIRM','PreparePayment.v1',bookingId), '1');
  assert.equal(armFault('payment','AFTER_CONSUMER_COMMIT','PreparePayment.v1',bookingId), '1');
  const pay = await booking.mutate('pay');
  assert.equal(pay.status, 202);
  const attemptId = pay.body.data.attemptId;
  await retryReading(
    () => request('GET', pay.body.data.statusUrl, { token: booking.customer }),
    result => result.status === 200 && result.body.data.instruction !== null,
  );
  const sql = "SELECT count(*) FILTER(WHERE sent_at IS NOT NULL)::int AS sent,count(*)::int AS commands FROM outbox WHERE envelope->>'type'='PreparePayment.v1' AND envelope->'payload'->>'bookingId'=$1";
  await retryReading(() => queryWorker('booking',sql,bookingId), result => result.sent === 1 && result.commands === 1);
  for (const service of ['booking','payment']) {
    assert.deepEqual(queryWorker(service, 'SELECT count(*)::int AS fired FROM test_runtime_faults WHERE booking_id=$1 AND fired_at IS NOT NULL',bookingId), { fired:1 });
  }
  assert.deepEqual(queryWorker('payment',
    'SELECT count(*)::int AS attempts FROM payment_attempts WHERE id=$1',attemptId), { attempts:1 });
  assert.deepEqual(queryWorker('payment',
    "SELECT count(*)::int AS operations FROM inbox_operations WHERE operation='booking:PreparePayment.v1:prepare:'||$1",attemptId), { operations:1 });
});

test('A broker outage leaves the accepted payment request in the durable outbox', { timeout: 45000 }, async () => {
  const booking = await createTestBooking();
  const bookingId = (await booking.read()).body.data.bookingId;
  const docker = (...args) => execFileSync('docker',['compose','--env-file',testEnv,...args],{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],
  });
  docker('stop','-t','1','rabbitmq');
  let accepted;
  try {
    accepted = await booking.mutate('pay');
    assert.equal(accepted.status,202);
    const sql = "SELECT count(*)::int AS pending FROM outbox WHERE sent_at IS NULL AND envelope->>'type'='PreparePayment.v1' AND envelope->'payload'->>'bookingId'=$1";
    assert.deepEqual(queryWorker('booking',sql,bookingId), { pending:1 });
    assert.equal((await request('GET','/health/ready')).status,503);
  } finally {
    docker('up','--no-build','--no-deps','-d','--wait','rabbitmq');
  }
  await retryReading(
    () => request('GET',accepted.body.data.statusUrl,{ token:booking.customer }),
    result => result.status===200 && Boolean(result.body.data.instruction),30000,
  );
  assert.equal((await booking.read()).body.data.state,'PAYMENT_PROCESSING');
});


if (process.env.RUN_PAYMENT_BENCHMARK === '1') {
  test('Capture async confirmation and HTTP mutation percentiles at 10 principals', { timeout: 25000 }, async () => {
    const local = await Promise.all(Array.from({ length: 10 }, async () => {
      const email = randomUUID() + '@example.test';
      assert.equal((await request('POST', api + '/auth/register', { body: { email, displayName: 'Benchmark Customer', password } })).status, 201);
      const credentials = await request('POST', api + '/auth/login', { body: { email, password } });
      assert.equal(credentials.status, 200);
      return createTestBooking(credentials.body.data.accessToken);
    }));
    const attempts = await Promise.all(local.map(async booking => {
      const started = performance.now();
      const pay = await booking.mutate('pay');
      const payMs = performance.now() - started;
      assert.equal(pay.status, 202);
      const data = await waitForPayment(pay.body.data.statusUrl, booking.customer);
      return { ...data, payMs };
    }));
    const expected = await Promise.all(attempts.map(attempt => webhook(sandboxFixture(attempt.instruction))));
    assert.ok(expected.every(entry => entry.status === 201 && entry.body.success));
    const settled = await Promise.all(local.map(item => pollBooking(item.read, ['CONFIRMED'])));
    const ids = settled.map(item => item.bookingId).join(',');
    const { entries: receivedAt } = queryWorker('payment',
      "SELECT jsonb_object_agg(i.booking_id,r.observed_at) AS entries FROM payment_attempt_intents i JOIN receipt_allocations a ON a.attempt_id=i.id JOIN receipts r ON r.id=a.receipt_id WHERE i.booking_id=ANY(string_to_array($1,',')::uuid[])",
      ids);
    const { entries: confirmedAt } = queryWorker('booking',
      "SELECT jsonb_object_agg(id,updated_at) AS entries FROM bookings WHERE id=ANY(string_to_array($1,',')::uuid[]) AND state='CONFIRMED'",
      ids);
    const logs = execFileSync('docker',['compose','--env-file',testEnv,'logs','--no-log-prefix','--no-color','--tail','5000','booking'],{
      encoding:'utf8',maxBuffer:2*1024*1024,
    }).split('\n').flatMap(line => {
      try {
        const record = JSON.parse(line);
        return record.event === 'QUOTE_DEPENDENCY' ? [record] : [];
      } catch { return []; }
    });
    const samples = local.map((entry,index) => {
      const bookingId = attempts[index].bookingId;
      const quoteDependency = logs.find(record => record.correlationId === entry.correlationId)?.durationMs;
      assert.equal(typeof quoteDependency, 'number');
      const confirmationMs = Date.parse(confirmedAt[bookingId]) - Date.parse(receivedAt[bookingId]);
      assert.ok(confirmationMs >= 0);
      return { bookingMs:entry.mutationMs, payMs:attempts[index].payMs, confirmationMs, quoteDependency };
    });
    const describe = name => {
      const values = samples.map(sample => sample[name]).sort((a,b)=>a-b);
      const p = q => Number(values[Math.ceil(values.length*q)-1].toFixed(3));
      return { p50:p(.5),p95:p(.95),p99:p(.99) };
    };
    const report = Object.fromEntries(Object.keys(samples[0]).map(name => [name,describe(name)]));
    const fs = require('node:fs');
    fs.mkdirSync('test-results',{ recursive:true });
    fs.writeFileSync('test-results/async-latency.json',JSON.stringify({ report,samples },null,2)+'\n');
    console.log(JSON.stringify(report));
    assert.ok(report.confirmationMs.p95 <= 5000);
    assert.ok(report.bookingMs.p95 <= 1000);
    assert.ok(report.payMs.p95 <= 1000);
  });
}


test('A cancelled pending hold stays closed when delayed Hold and Prepare arrive', { timeout: 50000 }, async () => {
  const token = await loginAs('CUSTOMER');
  const admin = await loginAs('ADMIN');
  const label = 'X-' + randomUUID().slice(0,12);
  const created = await request('POST',api+'/admin/rooms',{
    token:admin,body:{code:label,capacity:2,basePrice:'10000'},headers:{'Idempotency-Key':randomUUID()},
  });
  assert.equal(created.status,201);
  const roomId = created.body.data.id;
  const price = await request('POST',api+'/quotes',{token,body:{roomId,checkIn:dateAfter(80),checkOut:dateAfter(81),guestCount:1}});
  assert.equal(price.status,201);
  const docker = (...args) => execFileSync('docker',['compose','--env-file',testEnv,...args],{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],
  });
  let statusUrl, bookingId;
  docker('stop','-t','1','rabbitmq');
  try {
    const accepted = await request('POST',api+'/bookings',{
      token,body:{quoteId:price.body.data.quoteId},headers:{'Idempotency-Key':randomUUID()},
    });
    assert.equal(accepted.status,202);
    ({ statusUrl,bookingId } = accepted.body.data);
    const queued = queryWorker('booking',
      "UPDATE outbox SET lease_until=clock_timestamp()+interval '60 seconds' WHERE sent_at IS NULL AND envelope->>'type'='HoldRoom.v1' AND envelope->'payload'->>'bookingId'=$1 RETURNING true AS deferred",
      bookingId);
    assert.equal(queued.deferred,true);
    docker('restart','-t','1','booking');
    await retryReading(()=>request('GET',statusUrl,{token}),result=>result.body.data?.state==='PENDING_HOLD',10000);
    const cancel = await request('POST',statusUrl+'/cancel',{ token,headers:{'Idempotency-Key':randomUUID()} });
    assert.equal(cancel.status,202);
  } finally {
    docker('up','--no-build','--no-deps','-d','--wait','rabbitmq');
  }
  const cancelled = await retryReading(() => request('GET',statusUrl,{ token }),res => res.body.data?.state === 'CANCELLED',30000);
  assert.equal(cancelled.body.data.reasonCode,'CUSTOMER_CANCELLED');
  const ids = queryWorker('booking',
    'SELECT b.attempt_id,b.reservation_id,b.owner_id,s.id AS saga_id FROM bookings b JOIN booking_sagas s ON s.booking_id=b.id WHERE b.id=$1',bookingId);
  const closed = queryWorker('inventory',
    'SELECT i.state,count(r.id)::int AS reservations FROM reservation_intents i LEFT JOIN reservations r ON r.id=i.id WHERE i.id=$1 GROUP BY i.state',
    ids.reservation_id);
  assert.deepEqual(closed,{ state:'CLOSED',reservations:0 });

  // Send an unexpired delayed Hold with the original payload and operation identity.
  const deadline = new Date(Date.now()+60000).toISOString();
  queryWorker('booking',
    "UPDATE outbox SET lease_until=NULL,envelope=jsonb_set(envelope,'{deadline}',to_jsonb($2::text)) WHERE envelope->>'type'='HoldRoom.v1' AND envelope->'payload'->>'bookingId'=$1 RETURNING true AS sent",
    bookingId,deadline);
  const messageId = randomUUID();
  queryWorker('booking','INSERT INTO outbox(id,envelope) VALUES ($1,$2) RETURNING true AS queued',messageId,JSON.stringify({
    messageId, type:'PreparePayment.v1', schemaVersion:1, producer:'booking',occurredAt:new Date().toISOString(),
    correlationId:ids.saga_id,operationKey:'prepare:'+ids.attempt_id,deadline,
    payload:{bookingId,attemptId:ids.attempt_id,ownerId:ids.owner_id,reservationId:ids.reservation_id,
      amount:'10000',currency:'VND',holdExpiresAt:deadline},
  }));
  await retryReading(() => queryWorker('booking',
    "SELECT count(*)::int AS rejected FROM saga_steps WHERE saga_id=$1 AND kind IN ('RoomHoldRejected.v1','PaymentPreparationRejected.v1')",
    ids.saga_id),res => res.rejected===2);
  assert.equal(queryWorker('inventory',
    "SELECT envelope->'payload'->>'reason' AS reason FROM outbox WHERE envelope->>'type'='RoomHoldRejected.v1' AND envelope->'payload'->>'bookingId'=$1",
    bookingId).reason,'INTENT_CLOSED');
  assert.equal(queryWorker('payment',
    "SELECT envelope->'payload'->>'reason' AS reason FROM outbox WHERE envelope->>'type'='PaymentPreparationRejected.v1' AND envelope->'payload'->>'bookingId'=$1",
    bookingId).reason,'ATTEMPT_CLOSED');
  assert.equal((await request('GET',statusUrl,{token})).body.data.state,'CANCELLED');
  assert.deepEqual(queryWorker('payment',
    'SELECT instructions_closed,count(a.id)::int AS attempts FROM payment_attempt_intents i LEFT JOIN payment_attempts a ON a.id=i.id WHERE i.id=$1 GROUP BY i.instructions_closed',
    ids.attempt_id),{ instructions_closed:true,attempts:0 });
});


function brokerQueueDepth(queue) {
  const result = execFileSync('docker',['compose','--env-file',testEnv,'exec','-T',
    'rabbitmq','rabbitmqctl','list_queues','-p','booking','name','messages','--formatter=json'],{ encoding:'utf8' });
  const queues = JSON.parse(result.slice(result.indexOf('[')));
  return Number(queues.find(item => item.name === queue).messages);
}

test('Invalid broker payload goes to DLQ without mutating Inventory', { timeout:20000 }, async () => {
  const queueDepth = () => brokerQueueDepth('inventory.dlq.v1');
  const before = queueDepth();
  const outcome = container('booking', `
(async()=>{
 const conn=await require('amqplib').connect(process.env.BOOKING_BROKER_URL);
 const channel=await conn.createConfirmChannel();
 channel.publish('booking.commands.v1','inventory.HoldRoom.v1',Buffer.from('{"schemaVersion":9}'),{persistent:true,mandatory:true});
 await channel.waitForConfirms();
 await conn.close();
 console.log('confirmed');
})().catch(()=>{process.exitCode=1;});
`);
  assert.equal(outcome,'confirmed');
  assert.equal(await retryReading(queueDepth, count => count===before+1,12000),before+1);
});

test('Gateway rejects oversized bodies and preserves an explicit Origin allowlist', async () => {
  const http = require('node:http');
  const fresh = (path, method, headers, body) => new Promise((resolve, reject) => {
    const incoming = http.request(base + path, { method, headers, agent:false, timeout:5000 }, response => {
      response.resume();
      response.once('end', () => resolve({ status:response.statusCode, headers:response.headers }));
      response.once('error', reject);
    });
    incoming.once('timeout', () => incoming.destroy(Error('Gateway request timed out')));
    incoming.once('error', reject);
    incoming.end(body);
  });
  const body = JSON.stringify({ description:'x'.repeat(70000) });
  const rejected = await fresh(api+'/auth/register','POST',{
    'Content-Type':'application/json','Content-Length':Buffer.byteLength(body),
  },body);
  assert.equal(rejected.status,413);
  const preflight = await fresh(api+'/quotes','OPTIONS',{ Origin:origin,'Access-Control-Request-Method':'POST' });
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers['access-control-allow-origin'],origin);
  const external = await fresh(api+'/quotes','OPTIONS',{
    Origin:'https://untrusted.example','Access-Control-Request-Method':'POST',
  });
  assert.equal(external.status,403);
  assert.equal(external.headers['access-control-allow-origin'],undefined);
});

test('Database and broker restart preserve booking data in named volumes', { timeout: 60000 }, async () => {
  const fixture = await createTestBooking();
  const first = (await fixture.read()).body.data;
  execFileSync('docker',['compose','--env-file',testEnv,'restart','-t','2','postgres','rabbitmq'],{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],
  });
  await retryReading(() => request('GET','/health/ready'),res => res.status===200,30000);
  const second = (await fixture.read()).body.data;
  assert.equal(second.bookingId,first.bookingId);
  assert.equal(second.reservationId,first.reservationId);
  assert.equal(second.state,'AWAITING_PAYMENT');
});


test('Booking rejects expired and foreign quotes and atomically admits one same-key request', async () => {
  const token = await loginAs('CUSTOMER');
  const admin = await loginAs('ADMIN');
  const created = await request('POST',api+'/admin/rooms',{
    token:admin,body:{code:'Q-'+randomUUID().slice(0,12),capacity:2,basePrice:'10000'},
    headers:{'Idempotency-Key':randomUUID()},
  });
  assert.equal(created.status,201);
  const roomId = created.body.data.id;
  const quote = () => request('POST',api+'/quotes',{token,body:{roomId,checkIn:dateAfter(100),checkOut:dateAfter(101),guestCount:1}});
  const first = await quote();
  assert.equal(first.status,201);
  const email = randomUUID()+'@example.test';
  assert.equal((await request('POST',api+'/auth/register',{body:{email,displayName:'Another Customer',password}})).status,201);
  const login = await request('POST',api+'/auth/login',{body:{email,password}});
  assert.equal(login.status,200);
  const make = (quoteId,key,owner = token) => request('POST',api+'/bookings',{
    token:owner,body:{quoteId},headers:{'Idempotency-Key':key},
  });
  assert.equal((await make(first.body.data.quoteId,randomUUID(),login.body.data.accessToken)).status,404);
  assert.equal(queryWorker('inventory',
    "UPDATE quotes SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1 RETURNING true AS expired",
    first.body.data.quoteId).expired,true);
  assert.equal((await make(first.body.data.quoteId,randomUUID())).body.error.code,'QUOTE_EXPIRED');

  const second = await quote();
  assert.equal(second.status,201);
  const key=randomUUID(), quoteId=second.body.data.quoteId;
  const results=await Promise.all(Array.from({length:6},()=>make(quoteId,key)));
  const accepted=results.find(result=>result.status===202);
  assert.ok(accepted);
  for (const result of results) {
    if (result.status===202) assert.deepEqual(result.body,accepted.body);
    else assert.equal(result.body.error.code,'REQUEST_IN_PROGRESS');
  }
  assert.deepEqual((await make(quoteId,key)).body,accepted.body);
  const held=await pollBooking(()=>request('GET',accepted.body.data.statusUrl,{token}),['AWAITING_PAYMENT']);
  assert.equal(queryWorker('booking','SELECT count(*)::int AS bookings FROM bookings WHERE quote_id=$1',quoteId).bookings,1);
  assert.equal(queryWorker('inventory','SELECT count(*)::int AS holds FROM reservations WHERE id=$1 AND state=\'HELD\'',held.reservationId).holds,1);
});


test('Admin refunds only an eligible review receipt and preserves a confirmed booking', { timeout:45000 }, async () => {
  const booking=await createTestBooking();
  const accepted=await booking.mutate('pay');
  const attempt=await waitForPayment(accepted.body.data.statusUrl,booking.customer);
  assert.equal((await webhook(sandboxFixture(attempt.instruction))).body.success,true);
  const confirmed=await pollBooking(booking.read,['CONFIRMED']);
  const route=api+'/admin/payments';
  const allocated=queryWorker('payment','SELECT receipt_id AS id FROM receipt_allocations WHERE attempt_id=$1',attempt.attemptId).id;
  const refund=(id,token,key=randomUUID()) => request('POST',route+'/receipts/'+id+'/refund',{
    token,body:{reason:'Verify bounded review refund'},headers:{'Idempotency-Key':key},
  });
  assert.equal((await refund(allocated,booking.admin)).body.error.code,'RECEIPT_NOT_REFUNDABLE');

  const extra=sandboxFixture(attempt.instruction);
  assert.equal((await webhook(extra)).body.success,false);
  assert.equal(paymentFixture('/test/v1/payment/transactions',{fixtureId:randomUUID(),transfer:extra,refundOutcome:'rejected'}),201);
  const reviews=await request('GET',route+'/reviews?state=OPEN',{token:booking.admin});
  assert.equal(reviews.status,200);
  const review=reviews.body.data.find(item=>item.attemptId===attempt.attemptId&&item.reason==='EXTRA_PAYMENT');
  assert.ok(review);
  assert.equal((await refund(review.receiptId,booking.customer)).status,403);
  const scheduled=await request('POST',route+'/reconcile',{
    token:booking.admin,body:{receiptId:review.receiptId,reason:'Resolve verified test transfer'},
    headers:{'Idempotency-Key':randomUUID()},
  });
  assert.equal(scheduled.status,202);
  await retryReading(()=>request('GET',route+'/receipts/'+review.receiptId,{token:booking.admin}),
    result=>result.status===200&&result.body.data.mappingState==='MAPPED',10000);
  const keys=[randomUUID(),randomUUID()];
  const proposals=await Promise.all(keys.map(key=>refund(review.receiptId,booking.admin,key)));
  const successIndex=proposals.findIndex(result=>result.status===202);
  assert.ok(successIndex>=0);
  const success=proposals[successIndex];
  assert.equal(proposals.filter(result=>result.status===202).length,1);
  assert.deepEqual((await refund(review.receiptId,booking.admin,keys[successIndex])).body,success.body);
  const refundId=success.body.data.refundId;
  const rejected=await retryReading(()=>request('GET',route+'/refunds/'+refundId,{token:booking.admin}),
    result=>result.status===200&&result.body.data.state==='REJECTED',16000);
  assert.equal(rejected.body.data.amount,attempt.amount);
  assert.equal((await refund(review.receiptId,booking.admin)).body.error.code,'REFUND_REQUIRES_REVIEW');
  const retry=await request('POST',route+'/refunds/'+refundId+'/retry',{
    token:booking.admin,body:{reason:'Try terminal refund'},headers:{'Idempotency-Key':randomUUID()},
  });
  assert.equal(retry.body.error.code,'REFUND_REQUIRES_REVIEW');

  const second=sandboxFixture(attempt.instruction);
  assert.equal((await webhook(second)).body.success,false);
  assert.equal(paymentFixture('/test/v1/payment/transactions',{fixtureId:randomUUID(),transfer:second}),201);
  const { receiptId:secondId }=queryWorker('payment',
    "SELECT id AS \"receiptId\" FROM receipts WHERE attempt_id=$1 AND reference=$2 AND disposition='EXTRA_PAYMENT'",
    attempt.attemptId,second.referenceCode);
  assert.equal((await request('POST',route+'/reconcile',{
    token:booking.admin,body:{receiptId:secondId,reason:'Match second review receipt'},
    headers:{'Idempotency-Key':randomUUID()},
  })).status,202);
  await retryReading(()=>request('GET',route+'/receipts/'+secondId,{token:booking.admin}),
    result=>result.status===200&&result.body.data.mappingState==='MAPPED',10000);
  const secondRefund=await refund(secondId,booking.admin);
  assert.equal(secondRefund.status,202);
  await retryReading(()=>request('GET',route+'/refunds/'+secondRefund.body.data.refundId,{token:booking.admin}),
    result=>result.status===200&&result.body.data.state==='SUCCEEDED',16000);
  assert.equal((await booking.read()).body.data.state,confirmed.state);
});


test('Admin Saga recovery verifies version and replays the original operation', async () => {
  const booking=await createTestBooking();
  const pay=await booking.mutate('pay');
  const attempt=await waitForPayment(pay.body.data.statusUrl,booking.customer);
  const detail=(await booking.read()).body.data;
  const listed=await request('GET',api+'/admin/sagas?state=WAIT_PAYMENT',{token:booking.admin});
  assert.equal(listed.status,200);
  const saga=listed.body.data.find(row=>row.bookingId===detail.bookingId);
  assert.ok(saga);
  const route=api+'/admin/sagas/'+saga.sagaId;
  const recover=(token,version,key=randomUUID())=>request('POST',route+'/recover',{
    token,body:{reason:'Verify replay of outstanding PreparePayment',expectedVersion:version},headers:{'Idempotency-Key':key},
  });
  const current=(await request('GET',route,{token:booking.admin})).body.data;
  assert.equal((await recover(booking.customer,current.version)).status,403);
  assert.equal((await recover(booking.admin,current.version+99)).body.error.code,'VERSION_CONFLICT');
  const key=randomUUID();
  const replay=await recover(booking.admin,current.version,key);
  // A PaymentReady result can update the version between the read and the first recovery request.
  assert.ok([202,409].includes(replay.status));
  const valid=replay.status===202 ? replay : await recover(booking.admin,(await request('GET',route,{token:booking.admin})).body.data.version,key);
  assert.equal(valid.status,202);
  assert.equal(valid.body.data.commandIds.length,1);
  const data=(await request('GET',route,{token:booking.admin})).body.data;
  assert.ok(data.timeline.some(item=>item.kind==='ADMIN_RECOVER'));
  assert.equal(queryWorker('booking',
    "SELECT count(DISTINCT envelope->>'operationKey')::int AS identities FROM outbox WHERE envelope->>'type'='PreparePayment.v1' AND envelope->'payload'->>'bookingId'=$1",
    detail.bookingId).identities,1);
  assert.equal(queryWorker('payment','SELECT count(*)::int AS attempts FROM payment_attempts WHERE id=$1',attempt.attemptId).attempts,1);
});


test('Ambiguous cross-source matching retains different receipts and opens review', { timeout:25000 }, async () => {
  const booking=await createTestBooking();
  const pay=await booking.mutate('pay');
  const attempt=await waitForPayment(pay.body.data.statusUrl,booking.customer);
  const original=sandboxFixture(attempt.instruction,{transferAmount:101});
  const reusedReference=sandboxFixture(attempt.instruction,{referenceCode:original.referenceCode,transferAmount:102});
  assert.equal((await webhook(original)).body.success,false);
  assert.equal((await webhook(reusedReference)).body.success,false);
  for(let index=0;index<2;index++) {
    assert.equal(paymentFixture('/test/v1/payment/transactions',{fixtureId:randomUUID(),transfer:original}),201);
  }
  assert.equal((await request('POST',pay.body.data.statusUrl+'/check',{
    token:booking.customer,headers:{'Idempotency-Key':randomUUID()},
  })).status,202);
  const findings=await retryReading(()=>queryWorker('payment',
    "SELECT count(*)::int AS receipts,count(*) FILTER(WHERE mapping_state='ID_MAPPING_REVIEW')::int AS ambiguous FROM receipts WHERE attempt_id=$1 AND reference=$2",
    attempt.attemptId,original.referenceCode),result=>result.receipts===4);
  assert.deepEqual(findings,{receipts:4,ambiguous:3});
  assert.equal((await booking.read()).body.data.state,'PAYMENT_PROCESSING');
  assert.equal(queryWorker('payment','SELECT count(*)::int AS allocations FROM receipt_allocations WHERE attempt_id=$1',attempt.attemptId).allocations,0);
});


test('Inventory rejects an expired hold even when the expiry scan is paused', { timeout:35000 }, async () => {
  const booking=await createTestBooking();
  const held=(await booking.read()).body.data;
  const pay=await booking.mutate('pay');
  const attempt=await waitForPayment(pay.body.data.statusUrl,booking.customer);
  assert.equal(armFault('inventory','PAUSE_EXPIRY','ReservationExpired.v1',booking.roomId),'1');
  try {
    assert.equal(queryWorker('inventory',
      "UPDATE reservations SET expires_at=clock_timestamp() WHERE id=$1 AND state='HELD' RETURNING state",
      held.reservationId).state,'HELD');
    assert.deepEqual(queryWorker('inventory','SELECT state FROM reservations WHERE id=$1',held.reservationId),{state:'HELD'});
    const transfer=sandboxFixture(attempt.instruction);
    assert.equal((await webhook(transfer)).body.success,true);
    await pollBooking(booking.read,['REFUND_PENDING'],13000);
    assert.equal(queryWorker('booking','SELECT state FROM booking_sagas WHERE booking_id=$1',held.bookingId).state,'WAIT_REFUND');
    execFileSync('docker',['compose','--env-file',testEnv,'restart','-t','1','booking'],{
      encoding:'utf8',stdio:['ignore','pipe','pipe'],
    });
    await retryReading(booking.read,response=>response.body.data?.state==='REFUND_PENDING');
    assert.equal(paymentFixture('/test/v1/payment/transactions',{fixtureId:randomUUID(),transfer}),201);
    assert.equal((await request('POST',pay.body.data.statusUrl+'/check',{
      token:booking.customer,headers:{'Idempotency-Key':randomUUID()},
    })).status,202);
    await retryReading(booking.read,response=>response.body.data?.state==='CANCELLED',18000);
    assert.equal(queryWorker('inventory','SELECT state FROM reservations WHERE id=$1',held.reservationId).state,'EXPIRED');
    assert.equal(queryWorker('inventory',
      "SELECT envelope->'payload'->>'reason' AS reason FROM outbox WHERE envelope->>'type'='ReservationConfirmationRejected.v1' AND envelope->'payload'->>'bookingId'=$1",
      held.bookingId).reason,'HOLD_EXPIRED');
    const fresh=await request('POST',api+'/quotes',{
      token:booking.customer,body:{roomId:booking.roomId,checkIn:dateAfter(51),checkOut:dateAfter(52),guestCount:1},
    });
    assert.equal(fresh.status,201);
  } finally {
    queryWorker('inventory',
      "UPDATE test_runtime_faults SET remaining=0 WHERE point='PAUSE_EXPIRY' AND booking_id=$1 RETURNING true AS released",booking.roomId);
  }
});

test('A confirmed reservation is recovered from Inventory before its delayed result arrives', { timeout:17000 }, async () => {
  const booking=await createTestBooking();
  const item=(await booking.read()).body.data;
  const pay=await booking.mutate('pay');
  const attempt=await waitForPayment(pay.body.data.statusUrl,booking.customer);
  assert.equal(armFault('inventory','PAUSE_OUTBOX','ReservationConfirmed.v1',item.bookingId),'1');
  try {
    assert.equal((await webhook(sandboxFixture(attempt.instruction))).body.success,true);
    await retryReading(()=>queryWorker('inventory','SELECT state FROM reservations WHERE id=$1',item.reservationId),
      result=>result.state==='CONFIRMED',9000);
    assert.equal(queryWorker('inventory',
      "SELECT sent_at IS NULL AS delayed FROM outbox WHERE envelope->>'type'='ReservationConfirmed.v1' AND envelope->'payload'->>'bookingId'=$1",
      item.bookingId).delayed,true);
    assert.equal((await booking.read()).body.data.state,'CONFIRMING');
    execFileSync('docker',['compose','--env-file',testEnv,'restart','-t','1','booking'],{
      encoding:'utf8',stdio:['ignore','pipe','pipe'],
    });
    await retryReading(booking.read,response=>response.body.data?.state==='CONFIRMING',5000);
    const timer=queryWorker('booking',
      "UPDATE booking_sagas SET step_deadline=clock_timestamp() WHERE booking_id=$1 AND state='WAIT_CONFIRM' RETURNING id",item.bookingId);
    await pollBooking(booking.read,['CONFIRMED']);
    assert.equal(queryWorker('booking','SELECT count(*)::int AS refunds FROM booking_recovery WHERE booking_id=$1',item.bookingId).refunds,0);
    const view=await request('GET',api+'/admin/sagas/'+timer.id,{token:booking.admin});
    assert.ok(view.body.data.timeline.some(entry=>entry.kind==='INVENTORY_CONFIRM_RECONCILED'));
  } finally {
    queryWorker('inventory',
      "UPDATE test_runtime_faults SET remaining=0 WHERE point='PAUSE_OUTBOX' AND booking_id=$1 RETURNING true AS released",item.bookingId);
  }
});

test('Compensation waits while Inventory is offline and resumes after it restarts', { timeout:45000 }, async () => {
  const booking=await createTestBooking();
  const id=(await booking.read()).body.data;
  const docker=(...args)=>execFileSync('docker',['compose','--env-file',testEnv,...args],{
    encoding:'utf8',stdio:['ignore','pipe','pipe'],
  });
  try {
    docker('stop','-t','1','inventory');
    assert.ok([502,504].includes((await request('GET',api+'/property')).status));
    assert.equal((await booking.mutate('cancel')).status,202);
    await retryReading(()=>queryWorker('booking','SELECT instructions_closed FROM bookings WHERE id=$1',id.bookingId),
      result=>result.instructions_closed,7000);
    assert.equal((await booking.read()).body.data.state,'CANCELLING');
  } finally {
    docker('up','--no-build','--no-deps','-d','--wait','--scale','inventory=2','inventory');
  }
  await retryReading(booking.read,result=>result.body.data?.state==='CANCELLED',22000);
  assert.equal(queryWorker('inventory','SELECT state FROM reservations WHERE id=$1',id.reservationId).state,'RELEASED');
});

test('After a Gateway timeout, retrying the same key returns the committed booking', { timeout:18000 }, async () => {
  const fixture=await createTestBooking();
  const token=fixture.customer;
  const quote=await request('POST',api+'/quotes',{
    token,body:{roomId:fixture.roomId,checkIn:dateAfter(150),checkOut:dateAfter(151),guestCount:1},
  });
  assert.equal(quote.status,201);
  const quoteId=quote.body.data.quoteId;
  assert.equal(armFault('booking','AFTER_HTTP_COMMIT','CreateBooking',quoteId),'1');
  const key=randomUUID();
  const book=()=>request('POST',api+'/bookings',{token,body:{quoteId},headers:{'Idempotency-Key':key}});
  const lost=await book();
  assert.equal(lost.status,504);
  const existing=queryWorker('booking','SELECT id FROM bookings WHERE quote_id=$1',quoteId);
  const replay=await book();
  assert.equal(replay.status,202);
  assert.equal(replay.body.data.bookingId,existing.id);
  const launches=queryWorker('booking',
    "SELECT count(*)::int AS commands FROM outbox WHERE envelope->>'type'='HoldRoom.v1' AND envelope->'payload'->>'bookingId'=$1",existing.id);
  assert.equal(launches.commands,1);
});


test('Booking cannot be held by competing contained or partially overlapping ranges', async () => {
  const booking=await createTestBooking();
  const token=booking.customer;
  const stays=[[120,124],[121,122],[121,125],[120,124]];
  const quotes=await Promise.all(stays.map(([from,to])=>request('POST',api+'/quotes',{
    token,body:{roomId:booking.roomId,checkIn:dateAfter(from),checkOut:dateAfter(to),guestCount:1},
  })));
  assert.ok(quotes.every(result=>result.status===201));
  const accepted=await Promise.all(quotes.map(item=>request('POST',api+'/bookings',{
    token,body:{quoteId:item.body.data.quoteId},headers:{'Idempotency-Key':randomUUID()},
  })));
  assert.ok(accepted.every(item=>item.status===202));
  const settled=await Promise.all(accepted.map(item=>pollBooking(
    ()=>request('GET',item.body.data.statusUrl,{token}),['AWAITING_PAYMENT','FAILED'])));
  assert.equal(settled.filter(item=>item.state==='AWAITING_PAYMENT').length,1);
  assert.equal(settled.filter(item=>item.reasonCode==='ROOM_UNAVAILABLE').length,3);
});

test('Owner service rejects tokens with an invalid algorithm, issuer, audience, signature or expiry', async () => {
  const { SignJWT }=await import('jose');
  const { createPrivateKey,generateKeyPairSync }=require('node:crypto');
  const canonical=(await request('GET',api+'/auth/.well-known/jwks.json')).body.keys[0];
  const privateKey=createPrivateKey(Buffer.from(process.env.IDENTITY_SIGNING_KEY_B64,'base64'));
  const other=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey;
  const encode=(options={})=>new SignJWT({kind:'user',role:'ADMIN'})
    .setProtectedHeader({alg:options.alg ?? 'RS256',kid:canonical.kid})
    .setIssuer(options.issuer ?? process.env.JWT_ISSUER).setAudience(options.audience ?? 'booking-api')
    .setSubject(randomUUID()).setIssuedAt().setExpirationTime(options.expires ?? '2m')
    .sign(options.key ?? privateKey);
  for (const options of [
    {issuer:'another-identity'},{audience:'internal-only'},{expires:Math.floor(Date.now()/1000)-30},
    {key:other},{alg:'HS256',key:Buffer.from(randomUUID())},
  ]) {
    const token=await encode(options);
    const response=await request('GET',api+'/admin/property',{token});
    assert.equal(response.status,401);
    assert.equal(response.body.error.code,'TOKEN_INVALID');
  }
});

test('Retry exhausts its budget and Admin can replay the same operation key', { timeout:45000 }, async () => {
  const booking=await createTestBooking();
  const detail=(await booking.read()).body.data;
  const count=brokerQueueDepth('payment.dlq.v1');
  assert.equal(armFault('payment','BEFORE_CONSUMER_COMMIT','PreparePayment.v1',detail.bookingId,4),'1');
  const pay=await booking.mutate('pay');
  assert.equal(pay.status,202);
  await retryReading(()=>brokerQueueDepth('payment.dlq.v1'),before=>before===count+1,30000);
  assert.deepEqual(queryWorker('payment',
    "SELECT remaining FROM test_runtime_faults WHERE point='BEFORE_CONSUMER_COMMIT' AND booking_id=$1",detail.bookingId),{remaining:0});
  assert.equal(queryWorker('payment','SELECT count(*)::int AS attempts FROM payment_attempts WHERE id=$1',pay.body.data.attemptId).attempts,0);
  const list=await request('GET',api+'/admin/sagas?state=WAIT_PAYMENT',{token:booking.admin});
  const saga=list.body.data.find(item=>item.bookingId===detail.bookingId);
  assert.ok(saga);
  const recovered=await request('POST',api+'/admin/sagas/'+saga.sagaId+'/recover',{
    token:booking.admin,body:{reason:'Exhausted prepare retries',expectedVersion:saga.version},
    headers:{'Idempotency-Key':randomUUID()},
  });
  assert.equal(recovered.status,202);
  assert.ok((await waitForPayment(pay.body.data.statusUrl,booking.customer)).instruction);
  assert.deepEqual(queryWorker('booking',
    "SELECT count(DISTINCT envelope->>'operationKey')::int AS identities,count(*)::int AS commands FROM outbox WHERE envelope->>'type'='PreparePayment.v1' AND envelope->'payload'->>'bookingId'=$1",detail.bookingId),
  {identities:1,commands:2});
});


test('A simultaneous pay/cancel race accepts exactly one mutation', async () => {
  const booking=await createTestBooking();
  const statuses=await Promise.all([booking.mutate('pay'),booking.mutate('cancel')]);
  assert.deepEqual(statuses.map(result=>result.status).sort(),[202,409]);
  const winner=statuses[0].status===202 ? 'PAYMENT_PROCESSING' : 'CANCELLED';
  await pollBooking(booking.read,[winner]);
});


test('Competing confirm and release commands serialize at Inventory', { timeout:35000 }, async () => {
  const round=async ()=>{
    const booking=await createTestBooking();
    const held=(await booking.read()).body.data;
    const pay=await booking.mutate('pay');
    const attempt=await waitForPayment(pay.body.data.statusUrl,booking.customer);
    assert.equal(armFault('booking','PAUSE_OUTBOX','ConfirmReservation.v1',held.bookingId),'1');
    assert.equal((await webhook(sandboxFixture(attempt.instruction))).body.success,true);
    await pollBooking(booking.read,['CONFIRMING']);
    const data=queryWorker('booking',
      'SELECT b.quote_id,b.room_id,s.id AS saga_id FROM bookings b JOIN booking_sagas s ON s.booking_id=b.id WHERE b.id=$1',held.bookingId);
    const messageId=randomUUID();
    const delayed={
      messageId,type:'ReleaseReservation.v1',schemaVersion:1,producer:'booking',
      occurredAt:new Date().toISOString(),correlationId:data.saga_id,
      operationKey:'release:'+held.reservationId,payload:{
        bookingId:held.bookingId,reservationId:held.reservationId,roomId:data.room_id,
        quoteId:data.quote_id,reason:'CONFIRM_REJECTED',
      },
    };
    queryWorker('booking',
      "WITH resumed AS (UPDATE test_runtime_faults SET remaining=0 WHERE point='PAUSE_OUTBOX' AND booking_id=$3) INSERT INTO outbox(id,envelope) VALUES ($1,$2) RETURNING id",
      messageId,JSON.stringify(delayed),held.bookingId);
    const final=await pollBooking(booking.read,['CONFIRMED','REFUND_PENDING'],15000);
    const reservation=queryWorker('inventory','SELECT state FROM reservations WHERE id=$1',held.reservationId);
    const recovery=queryWorker('booking','SELECT count(*)::int AS refunds FROM booking_recovery WHERE booking_id=$1',held.bookingId);
    if (final.state==='CONFIRMED') {
      assert.equal(reservation.state,'CONFIRMED');
      assert.equal(recovery.refunds,0);
    } else {
      assert.equal(reservation.state,'RELEASED');
      assert.equal(recovery.refunds,1);
    }
    return final.state;
  };
  const outcomes=await Promise.all(Array.from({length:4},round));
  assert.equal(outcomes.length,4);
});

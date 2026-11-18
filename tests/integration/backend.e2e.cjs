const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');

const base = process.env.TEST_GATEWAY_URL || 'http://localhost:18080';
const origin = new URL(base).origin;
const api = '/api/v1';
const password = randomUUID();

async function request(method, path, { body, token, cookie, headers = {} } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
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

async function loginAs(role) {
  const login = await request('POST', api + '/auth/login', { body: {
    email: process.env['DEMO_' + role + '_EMAIL'], password: process.env['DEMO_' + role + '_PASSWORD'],
  } });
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
  const archived = await request('POST', api + '/admin/rooms/' + roomId + '/archive', {
    token: admin, headers: { 'If-Match': '"4"', 'Idempotency-Key': randomUUID() },
  });
  assert.equal(archived.status, 200);
  assert.equal((await request('GET', api + '/rooms/' + roomId)).status, 404);
  assert.equal((await quote(form)).body.error.code, 'ROOM_INACTIVE');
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

  const list = await request('GET', api + '/bookings?state=AWAITING_PAYMENT', { token: customer });
  assert.equal(list.status, 200);
  assert.ok(list.body.meta.total >= 3);
  assert.ok(list.body.data.every(item => item.state === 'AWAITING_PAYMENT'));
});


async function createTestBooking() {
  const admin = await loginAs('ADMIN');
  const customer = await loginAs('CUSTOMER');
  const room = await request('POST', api + '/admin/rooms', {
    token: admin, body: { code: 'P-' + randomUUID().slice(0, 12), capacity: 2, basePrice: '550000' },
    headers: { 'Idempotency-Key': randomUUID() },
  });
  assert.equal(room.status, 201);
  const quote = await request('POST', api + '/quotes', {
    token: customer, body: { roomId: room.body.data.id, checkIn: dateAfter(51), checkOut: dateAfter(52), guestCount: 1 },
  });
  assert.equal(quote.status, 201);
  const made = await request('POST', api + '/bookings', {
    token: customer, body: { quoteId: quote.body.data.quoteId }, headers: { 'Idempotency-Key': randomUUID() },
  });
  assert.equal(made.status, 202);
  const { statusUrl } = made.body.data;
  const read = () => request('GET', statusUrl, { token: customer });
  await pollBooking(read, ['AWAITING_PAYMENT']);
  const mutate = (action, key = randomUUID()) => request('POST', statusUrl + '/' + action, {
    token: customer, headers: { 'Idempotency-Key': key },
  });
  return { admin, customer, read, mutate, roomId: room.body.data.id, statusUrl };
}

function sandboxFixture(instruction, changes = {}) {
  const local = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
  return { id: Math.floor(Date.now() * 1000 + Math.random() * 1000), gateway: 'Test Bank',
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
  return execFileSync('docker', ['compose', '--env-file', '.env.booking-test', 'exec', '-T', service,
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

test('Late receipt reconciles and refunds once despite losing the first provider response', { timeout: 45000 }, async () => {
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
  const final = await pollBooking(booking.read, ['CANCELLED'], 36000);
  assert.equal(final.confirmedAt, null);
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


function armFault(service, point, type, bookingId) {
  return container(service, `
const db = new (require('pg').Pool)({connectionString:process.env[process.argv[1].toUpperCase()+'_DATABASE_URL']});
db.query('INSERT INTO test_runtime_faults(point,message_type,booking_id) VALUES ($1,$2,$3)',process.argv.slice(2))
 .then(r=>console.log(r.rowCount)).catch(error=>{console.error(error.code);process.exitCode=1;}).finally(()=>db.end());
`, service, point, type, bookingId);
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
  const docker = (...args) => execFileSync('docker',['compose','--env-file','.env.booking-test',...args],{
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
    docker('start','rabbitmq');
  }
  await retryReading(
    () => request('GET',accepted.body.data.statusUrl,{ token:booking.customer }),
    result => result.status===200 && Boolean(result.body.data.instruction),30000,
  );
  assert.equal((await booking.read()).body.data.state,'PAYMENT_PROCESSING');
});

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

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

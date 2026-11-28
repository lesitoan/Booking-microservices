const assert = require('node:assert/strict');
const { randomUUID, createHmac } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { createServer } = require('node:http');
const Module = require('node:module');
const path = require('node:path');
const { test, before, after, beforeEach } = require('node:test');
const express = require('../../apps/api-gateway/node_modules/express');
const { generateKeyPair, exportJWK, SignJWT } = require('../../apps/api-gateway/node_modules/jose');
const ts = require('../../apps/web/node_modules/typescript');
const { NextRequest } = require('../../apps/web/node_modules/next/server');

const secret = 'local-rate-limit-regression-secret-' + randomUUID();
let upstreamServer, gatewayServer, gateway, service, GatewayService, app;
let tokenA, tokenB, tokenA2, invalidToken;
let webProxy;

async function listen(application) {
  const server = createServer(application);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return server;
}
function origin(server) { return 'http://127.0.0.1:' + server.address().port; }
function signed(ip, method, url, timestamp = Date.now()) {
  const time = String(timestamp);
  const proto = 'https';
  const payload = ['v1', ip, time, method, url, proto].join('\n');
  return {
    'X-Booking-Client-IP': ip, 'X-Booking-Client-Time': time, 'X-Booking-Client-Proto': proto,
    'X-Booking-Client-Signature': createHmac('sha256', secret).update(payload).digest('hex'),
  };
}
async function request(method, url, { ip = '203.0.113.1', token, headers = {}, body } = {}) {
  return fetch(gateway + url, {
    method,
    headers: { ...signed(ip, method, url), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
    ...(body === undefined ? {} : { body }),
  });
}
async function status(response, expected) {
  assert.equal(response.status, expected, await response.text());
}

before(async () => {
  const keys = await generateKeyPair('RS256');
  const jwk = { ...await exportJWK(keys.publicKey), kid: 'local-rate-test' };
  const upstream = express();
  upstream.use(express.raw({ type: () => true }));
  upstream.get('/api/v1/auth/.well-known/jwks.json', (_req, res) => res.json({ keys: [jwk] }));
  upstream.use((req, res) => {
    if (req.path === '/api/v1/auth/refresh') {
      res.append('Set-Cookie', 'refresh=new; HttpOnly; Path=/api/v1/auth');
      res.append('Set-Cookie', 'other=kept; Path=/');
    }
    res.status(200).json({ ip: req.get('X-Forwarded-For'), protocol: req.get('X-Forwarded-Proto'),
      authorization: req.get('Authorization'), cookie: req.get('Cookie'),
      origin: req.get('Origin'), idempotency: req.get('Idempotency-Key'),
      method: req.method, url: req.originalUrl, body: req.body?.toString() });
  });
  upstreamServer = await listen(upstream);
  Object.assign(process.env, { APP_PROFILE: 'test', GATEWAY_STANDARD_RATE: 'true',
    CORS_ORIGINS: 'http://localhost:3001', WEB_IP_FORWARDING_SECRET: secret,
    JWT_ISSUER: 'booking-identity', VERCEL: '1' });
  for (const name of ['IDENTITY', 'INVENTORY', 'BOOKING', 'PAYMENT']) process.env[name + '_URL'] = origin(upstreamServer);
  ({ GatewayService } = require('../../apps/api-gateway/dist/modules/routing/proxy.service'));
  const { correlation, errorResponse } = require('../../apps/api-gateway/dist/platform/http');
  app = express();
  app.set('trust proxy', ['loopback']);
  app.use(express.raw({ type: () => true }));
  app.use(correlation);
  app.use((req, res, next) => service.forward(req, res).catch(next));
  app.use(errorResponse);
  gatewayServer = await listen(app);
  gateway = origin(gatewayServer);
  async function token(id) {
    return new SignJWT({ kind: 'user', role: 'CUSTOMER' }).setProtectedHeader({ alg: 'RS256', kid: jwk.kid })
      .setJti(randomUUID()).setSubject(id).setIssuer('booking-identity').setAudience('booking-api')
      .setIssuedAt().setExpirationTime('10m').sign(keys.privateKey);
  }
  const idA = randomUUID();
  tokenA = await token(idA); tokenA2 = await token(idA); tokenB = await token(randomUUID());
  invalidToken = tokenA.slice(0, -8) + 'invalid!';
  const file = path.resolve(__dirname, '../../apps/web/src/proxy.ts');
  const compiled = new Module(file, module);
  compiled.filename = file;
  compiled.paths = Module._nodeModulePaths(path.dirname(file));
  compiled._compile(ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, file);
  webProxy = compiled.exports.proxy;
});
beforeEach(() => { service?.onModuleDestroy(); service = new GatewayService(); });
after(async () => {
  service?.onModuleDestroy();
  for (const server of [gatewayServer, upstreamServer]) {
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  }
});

test('all six standard quotas retain their configured values and Retry-After', async () => {
  for (const [group, method, url, count, token] of [
    ['auth', 'POST', '/api/v1/auth/login', 10],
    ['session', 'POST', '/api/v1/auth/refresh', 120],
    ['booking', 'POST', '/api/v1/bookings', 30, tokenA],
    ['write', 'POST', '/api/v1/quotes', 500, tokenA],
    ['read', 'GET', '/api/v1/bookings', 1800, tokenA],
    ['webhook', 'POST', '/webhooks/sepay', 600],
  ]) {
    for (let sent = 0; sent < count; sent += 40) {
      const replies = await Promise.all(Array.from({ length: Math.min(40, count - sent) }, () => request(method, url, { token })));
      for (const reply of replies) await status(reply, 200);
    }
    const limited = await request(method, url, { token });
    assert.equal(limited.status, 429, group);
    assert.ok(Number(limited.headers.get('Retry-After')) > 0, group);
    assert.equal((await limited.json()).error.code, 'RATE_LIMITED');
  }
});

test('different authenticated users at the same IP have separate budgets and rotated tokens share a budget', async () => {
  for (let i = 0; i < 30; i++) await status(await request('POST', '/api/v1/bookings', { token: tokenA }), 200);
  await status(await request('POST', '/api/v1/bookings', { ip: '203.0.113.99', token: tokenA2 }), 429);
  await status(await request('POST', '/api/v1/bookings', { token: tokenB }), 200);
  await status(await request('GET', '/api/v1/bookings', { token: tokenA }), 200);
});

test('different visitor IPs have separate anonymous limits and spoofing headers cannot renew the budget', async () => {
  for (let i = 0; i < 10; i++) await status(await request('POST', '/api/v1/auth/login'), 200);
  await status(await request('POST', '/api/v1/auth/login', { headers: {
    'X-Forwarded-For': '198.51.100.10', 'X-Real-IP': '198.51.100.11', 'CF-Connecting-IP': '198.51.100.12',
  } }), 429);
  await status(await request('POST', '/api/v1/auth/login', { ip: '203.0.113.2' }), 200);
});

test('tampered, expired and cross-path signed identities are rejected', async () => {
  for (const headers of [
    { 'X-Booking-Client-IP': '198.51.100.22' },
    { 'X-Booking-Client-Proto': 'http' },
    signed('203.0.113.1', 'POST', '/api/v1/auth/login', Date.now() - 61000),
    signed('203.0.113.1', 'GET', '/api/v1/rooms'),
    { 'X-Booking-Client-Signature': 'f'.repeat(64) },
  ]) await status(await request('POST', '/api/v1/auth/login', { headers }), 400);
});

test('untrusted direct connections ignore spoofed forwarding headers', async () => {
  app.set('trust proxy', false);
  try {
    const reply = await fetch(gateway + '/api/v1/rooms', { headers: { 'X-Forwarded-For': '198.51.100.44' } });
    assert.equal((await reply.json()).ip, '127.0.0.1');
  } finally { app.set('trust proxy', ['loopback']); }
});

test('trusted proxy addresses are resolved from the nearest untrusted hop', async () => {
  const reply = await fetch(gateway + '/api/v1/rooms', { headers: {
    'X-Forwarded-For': '192.0.2.99, 198.51.100.44', 'X-Forwarded-Proto': 'https',
  } });
  const body = await reply.json();
  assert.equal(body.ip, '198.51.100.44');
  assert.equal(body.protocol, 'https');
});

test('IPv4-mapped IPv6 and expanded IPv6 cannot create duplicate IP buckets', async () => {
  for (const [first, second] of [['::ffff:203.0.113.1', '203.0.113.1'], ['0:0:0:0:0:ffff:cb00:7103', '203.0.113.3'], ['2001:db8::1', '2001:0db8:0:0:0:0:0:1']]) {
    for (let i = 0; i < 10; i++) await status(await request('POST', '/api/v1/auth/login', { ip: first }), 200);
    await status(await request('POST', '/api/v1/auth/login', { ip: second }), 429);
  }
});

test('protected reads and writes verify JWTs before choosing user buckets', async () => {
  await status(await request('GET', '/api/v1/bookings', { token: invalidToken }), 401);
  await status(await request('POST', '/api/v1/quotes'), 401);
  await status(await request('GET', '/api/v1/bookings', { token: tokenA }), 200);
});

test('Next.js signs the platform IP and preserves payload, cookies, query and idempotency through rewrites', async () => {
  const url = '/api/v1/auth/refresh?source=web%20local';
  const input = new NextRequest('https://web.example.test' + url, { method: 'POST', headers: {
    'X-Forwarded-For': '2001:db8::123', 'X-Booking-Client-IP': '198.51.100.250',
    'X-Booking-Client-Signature': 'forged', cookie: 'refresh=old',
    Origin: 'http://localhost:3001', 'Content-Type': 'application/json', 'Idempotency-Key': 'test-key',
  } });
  const forwarded = webProxy(input);
  const headers = {};
  for (const name of forwarded.headers.get('x-middleware-override-headers').split(',')) {
    headers[name] = forwarded.headers.get('x-middleware-request-' + name);
  }
  const response = await fetch(gateway + url, { method: 'POST', headers, body: '{"test":"body"}' });
  assert.equal(response.status, 200);
  assert.equal(response.headers.getSetCookie().length, 2);
  const data = await response.json();
  assert.equal(data.ip, '2001:db8::123'); assert.equal(data.protocol, 'https');
  assert.equal(data.cookie, 'refresh=old'); assert.equal(data.idempotency, 'test-key');
  assert.equal(data.origin, 'http://localhost:3001'); assert.equal(data.url, url);
  assert.equal(data.body, '{"test":"body"}');
});

test('Next.js requires its server secret on Vercel and strips caller signatures during local fallback', () => {
  const input = new NextRequest('https://web.example.test/api/v1/rooms', { headers: {
    'X-Forwarded-For': '203.0.113.3', 'X-Booking-Client-Signature': 'forged',
  } });
  delete process.env.WEB_IP_FORWARDING_SECRET;
  try {
    assert.equal(webProxy(input).status, 503);
    delete process.env.VERCEL;
    const response = webProxy(input);
    assert.equal(response.headers.get('x-middleware-request-x-booking-client-signature'), null);
  } finally { process.env.WEB_IP_FORWARDING_SECRET = secret; process.env.VERCEL = '1'; }
});

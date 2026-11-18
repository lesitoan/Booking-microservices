import { createHash, createPrivateKey, createPublicKey, timingSafeEqual } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { SignJWT } from 'jose';
import { actor, issuer } from '../../../../packages/technical/auth';
import { configuredGatewayOriginList, env, profile } from '../../../../packages/technical/config';
import { ApiError, parse, reply } from '../../../../packages/technical/http';
import { credentials, emptyBody, registration, serviceTokenRequest } from '../../../../packages/contracts/identity';
import { accessTokenSeconds, type User } from '../core/identity';
import { Users } from '../data/users';

const prefix = '/api/v1/auth';
const cookieName = 'booking_refresh';

function refreshCookie(request: Request): string | undefined {
  const pair = request.get('Cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith(cookieName + '='));
  const token = pair?.slice(cookieName.length + 1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}

export function mountAuth(server: Express, users: Users): void {
  const signingKey = createPrivateKey(Buffer.from(env('IDENTITY_SIGNING_KEY_B64'), 'base64'));
  if (signingKey.asymmetricKeyType !== 'rsa' || (signingKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) {
    throw new Error('Invalid configuration IDENTITY_SIGNING_KEY_B64');
  }
  const publicKey = createPublicKey(signingKey);
  const keyId = createHash('sha256').update(publicKey.export({ type: 'spki', format: 'der' })).digest('base64url');
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: keyId, use: 'sig', alg: 'RS256' };
  const origins = configuredGatewayOriginList();
  const serviceSecret = env('BOOKING_SERVICE_SECRET');
  if (serviceSecret.length < 32) throw new Error('Invalid configuration BOOKING_SERVICE_SECRET');
  const secretHash = createHash('sha256').update('booking:' + serviceSecret).digest();

  const sameOrigin = (request: Request) => {
    if (!origins.includes(request.get('Origin') ?? '')) throw new ApiError(403, 'FORBIDDEN', 'An allowed Origin is required.');
  };
  const cookieOptions = (request: Request) => ({
    path: prefix, httpOnly: true, sameSite: 'strict' as const,
    secure: profile() === 'demo' || request.secure || request.get('X-Forwarded-Proto') === 'https',
  });
  const token = (subject: string, audience: string, claims: Record<string, string>, seconds: number) =>
    new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: keyId })
      .setIssuer(issuer()).setAudience(audience).setSubject(subject).setIssuedAt()
      .setExpirationTime(Math.floor(Date.now() / 1000) + seconds).sign(signingKey);
  const session = async (request: Request, response: Response, user: User, refresh: string, maxAge: number) => {
    const accessToken = await token(user.id, 'booking-api', { kind: 'user', role: user.role }, accessTokenSeconds);
    response.cookie(cookieName, refresh, { ...cookieOptions(request), maxAge }).set('Cache-Control', 'no-store');
    reply(response, 200, { accessToken, expiresIn: accessTokenSeconds, user });
  };

  server.post(prefix + '/register', async (request, response) => {
    const form = parse(registration, request.body);
    const user = await users.register(form.email, form.displayName, form.password);
    reply(response, 201, user);
  });
  server.post(prefix + '/login', async (request, response) => {
    const form = parse(credentials, request.body);
    const result = await users.login(form.email, form.password);
    await session(request, response, result.user, result.refresh, result.maxAge);
  });
  server.post(prefix + '/refresh', async (request, response) => {
    sameOrigin(request);
    parse(emptyBody, request.body);
    const cookie = refreshCookie(request);
    const result = cookie ? await users.rotate(cookie, false) : null;
    if (!result) {
      response.clearCookie(cookieName, cookieOptions(request));
      throw new ApiError(401, 'SESSION_REVOKED', 'Refresh session is no longer valid.');
    }
    await session(request, response, result.user, result.refresh, result.maxAge);
  });
  server.post(prefix + '/logout', async (request, response) => {
    sameOrigin(request);
    parse(emptyBody, request.body);
    const cookie = refreshCookie(request);
    if (cookie) await users.rotate(cookie, true);
    response.clearCookie(cookieName, cookieOptions(request));
    reply(response, 200, { loggedOut: true });
  });
  server.get(prefix + '/me', async (request, response) => {
    const user = await actor(request);
    reply(response, 200, await users.get(user.id));
  });
  server.get(prefix + '/.well-known/jwks.json', (_request, response) => {
    response.set('Cache-Control', 'public, max-age=60').json({ keys: [jwk] });
  });
  server.post('/internal/v1/identity/service-tokens', async (request, response) => {
    const auth = request.get('Authorization') ?? '';
    const supplied = auth.startsWith('Basic ') && auth.length < 1024
      ? Buffer.from(auth.slice(6), 'base64') : Buffer.alloc(0);
    if (!timingSafeEqual(createHash('sha256').update(supplied).digest(), secretHash)) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Service credentials are invalid.');
    }
    const form = parse(serviceTokenRequest, request.body);
    const clients = await users.db.query<{ scopes: Record<string, string[]> }>("SELECT scopes FROM service_clients WHERE id='booking'");
    const allowed = clients.rows[0]?.scopes[form.audience] ?? [];
    if (form.scopes.some(scope => !allowed.includes(scope))) throw new ApiError(403, 'FORBIDDEN', 'Scope is not allowed.');
    const accessToken = await token('booking', form.audience, { kind: 'service', scope: [...new Set(form.scopes)].join(' ') }, 120);
    response.set('Cache-Control', 'no-store');
    reply(response, 200, { accessToken, expiresIn: 120 });
  });
}

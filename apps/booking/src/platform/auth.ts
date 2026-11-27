import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Request } from 'express';
import { uuid } from '../contracts/http';
import { serviceUrl } from './config';
import { ApiError } from './http';

export type Role = 'CUSTOMER' | 'ADMIN';
export type Actor = { id: string; role: Role };

const jwks = createRemoteJWKSet(
  new URL('/api/v1/auth/.well-known/jwks.json', serviceUrl('identity')),
  {
    timeoutDuration: 1500,
    cacheMaxAge: 600000,
    cooldownDuration: 1000,
  },
);

export function issuer(): string {
  return process.env.JWT_ISSUER ?? 'booking-identity';
}

export function bearer(request: Request): string {
  const header = request.get('Authorization');
  if (!header?.startsWith('Bearer ') || header.length > 4096) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Bearer token is required.');
  }
  return header.slice(7);
}

async function verify(request: Request, audience: string) {
  const token = bearer(request);
  try {
    return (
      await jwtVerify(token, jwks, {
        algorithms: ['RS256'],
        issuer: issuer(),
        audience,
        requiredClaims: ['exp', 'iat', 'sub'],
      })
    ).payload;
  } catch {
    throw new ApiError(401, 'TOKEN_INVALID', 'The token is invalid or expired.');
  }
}

export async function actor(request: Request, required?: Role): Promise<Actor> {
  const claims = await verify(request, 'booking-api');
  const id = uuid.safeParse(claims.sub);
  const role = claims.role;
  if (claims.kind !== 'user' || !id.success || (role !== 'CUSTOMER' && role !== 'ADMIN')) {
    throw new ApiError(401, 'TOKEN_INVALID', 'Invalid user principal.');
  }
  if (required && role !== required) {
    throw new ApiError(403, 'FORBIDDEN', 'The role cannot access this route.');
  }
  let response: Response;
  try {
    response = await fetch(new URL('/api/v1/auth/me', serviceUrl('identity')), {
      headers: { Authorization: 'Bearer ' + bearer(request) },
      signal: AbortSignal.timeout(1800),
      redirect: 'error',
    });
  } catch {
    throw new ApiError(503, 'DEPENDENCY_UNAVAILABLE', 'Session verification is unavailable.');
  }
  await response.body?.cancel().catch(() => undefined);
  if (response.status === 401 || response.status === 403)
    throw new ApiError(401, 'SESSION_REVOKED', 'The session is no longer valid.');
  if (!response.ok)
    throw new ApiError(503, 'DEPENDENCY_UNAVAILABLE', 'Session verification is unavailable.');
  return { id: id.data, role };
}

export async function requireBooking(
  request: Request,
  audience: 'inventory' | 'payment',
  scope: string,
): Promise<void> {
  const claims = await verify(request, audience);
  if (
    claims.kind !== 'service' ||
    claims.sub !== 'booking' ||
    typeof claims.scope !== 'string' ||
    !claims.scope.split(' ').includes(scope)
  ) {
    throw new ApiError(403, 'FORBIDDEN', 'The service token lacks the required scope.');
  }
}

export async function requireIdentityGate(request: Request): Promise<void> {
  const claims = await verify(request, 'booking');
  if (claims.kind !== 'service' || claims.sub !== 'identity' || claims.scope !== 'booking:account-gate')
    throw new ApiError(403, 'FORBIDDEN', 'Identity account gate credentials are required.');
}

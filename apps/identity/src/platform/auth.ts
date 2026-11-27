import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Request } from 'express';
import { uuid } from '../contracts/http';
import { serviceUrl } from './config';
import { ApiError } from './http';

export type Role = 'CUSTOMER' | 'ADMIN';
export type Actor = { id: string; role: Role; sessionVersion: number };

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
  const sessionVersion = claims.sv === undefined ? 0 : claims.sv;
  if (typeof sessionVersion !== 'number' || !Number.isSafeInteger(sessionVersion) || sessionVersion < 0)
    throw new ApiError(401, 'TOKEN_INVALID', 'Invalid session version.');
  return { id: id.data, role, sessionVersion };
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

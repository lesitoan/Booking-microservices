import { Injectable } from '@nestjs/common';
import { createHash, createPrivateKey, createPublicKey, timingSafeEqual } from 'node:crypto';
import { SignJWT } from 'jose';
import type { z } from 'zod';
import { issuer, type Actor } from '../../platform/auth';
import { configuredGatewayOriginList, env } from '../../platform/config';
import { ApiError } from '../../platform/http';
import { credentials, registration, serviceTokenRequest } from '../../contracts/identity';
import { accessTokenSeconds, type User } from '../../domain/identity';
import { UsersRepository } from './users.repository';

@Injectable()
export class AuthService {
  private readonly signingKey = createPrivateKey(
    Buffer.from(env('IDENTITY_SIGNING_KEY_B64'), 'base64'),
  );
  private readonly origins = configuredGatewayOriginList();
  private readonly secretHash: Buffer;
  readonly jwk;

  constructor(private readonly users: UsersRepository) {
    if (
      this.signingKey.asymmetricKeyType !== 'rsa' ||
      (this.signingKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
    ) {
      throw new Error('Invalid configuration IDENTITY_SIGNING_KEY_B64');
    }
    const publicKey = createPublicKey(this.signingKey);
    const keyId = createHash('sha256')
      .update(publicKey.export({ type: 'spki', format: 'der' }))
      .digest('base64url');
    this.jwk = { ...publicKey.export({ format: 'jwk' }), kid: keyId, use: 'sig', alg: 'RS256' };
    const secret = env('BOOKING_SERVICE_SECRET');
    if (secret.length < 32) throw new Error('Invalid configuration BOOKING_SERVICE_SECRET');
    this.secretHash = createHash('sha256')
      .update('booking:' + secret)
      .digest();
  }

  register(input: z.infer<typeof registration>) {
    return this.users.register(input.email, input.displayName, input.password);
  }
  async login(input: z.infer<typeof credentials>) {
    return this.session(await this.users.login(input.email, input.password));
  }
  async refresh(cookie?: string) {
    const result = cookie ? await this.users.rotate(cookie, false) : null;
    return result ? this.session(result) : null;
  }
  async logout(cookie?: string): Promise<void> {
    if (cookie) await this.users.rotate(cookie, true);
  }
  me(id: string) {
    return this.users.get(id);
  }
  changePassword(principal: Actor, currentPassword: string, newPassword: string) {
    return this.users.changePassword(principal, currentPassword, newPassword);
  }

  requireOrigin(origin?: string): void {
    if (!this.origins.includes(origin ?? ''))
      throw new ApiError(403, 'FORBIDDEN', 'An allowed Origin is required.');
  }
  requireServiceCredentials(authorization?: string): void {
    const supplied =
      authorization?.startsWith('Basic ') && authorization.length < 1024
        ? Buffer.from(authorization.slice(6), 'base64')
        : Buffer.alloc(0);
    if (!timingSafeEqual(createHash('sha256').update(supplied).digest(), this.secretHash)) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Service credentials are invalid.');
    }
  }
  async serviceToken(input: z.infer<typeof serviceTokenRequest>) {
    const allowed = await this.users.serviceScopes(input.audience);
    if (input.scopes.some((scope) => !allowed.includes(scope)))
      throw new ApiError(403, 'FORBIDDEN', 'Scope is not allowed.');
    return {
      accessToken: await this.token(
        'booking',
        input.audience,
        { kind: 'service', scope: [...new Set(input.scopes)].join(' ') },
        120,
      ),
      expiresIn: 120,
    };
  }
  accountGateToken() {
    return this.token('identity', 'booking', { kind: 'service', scope: 'booking:account-gate' }, 30);
  }
  private token(
    subject: string,
    audience: string,
    claims: Record<string, string | number>,
    seconds: number,
  ) {
    return new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: this.jwk.kid })
      .setIssuer(issuer())
      .setAudience(audience)
      .setSubject(subject)
      .setIssuedAt()
      .setExpirationTime(Math.floor(Date.now() / 1000) + seconds)
      .sign(this.signingKey);
  }
  private async session(result: { user: User; refresh: string; maxAge: number; sessionVersion: number }) {
    const accessToken = await this.token(
      result.user.id,
      'booking-api',
      { kind: 'user', role: result.user.role, sv: result.sessionVersion },
      accessTokenSeconds,
    );
    return { ...result, data: { accessToken, expiresIn: accessTokenSeconds, user: result.user } };
  }
}

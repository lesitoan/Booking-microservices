import { Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { hash, verify, argon2id } from 'argon2';
import { sqlCode } from '../../platform/db';
import { ApiError } from '../../platform/http';
import { sessionSeconds, type User } from '../../domain/identity';
import { IdentityDatabase } from '../database/identity-database';
import type { Actor } from '../../platform/auth';

type Session = { user: User; refresh: string; maxAge: number; sessionVersion: number };
const canSignIn = (state: string) => state === 'ACTIVE' || state === 'LOCKING';

const publicUser = { id: true, email: true, displayName: true, role: true } as const;
const wrapHash = (password: string) =>
  hash(password, { type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const makeToken = () => randomBytes(32).toString('base64url');
const userView = (user: {
  id: string;
  email: string;
  displayName: string;
  role: string;
}): User => ({ ...user, role: user.role as User['role'] });

@Injectable()
export class UsersRepository {
  private readonly unknownPasswordHash = wrapHash(randomBytes(32).toString('hex'));
  constructor(private readonly database: IdentityDatabase) {}

  async serviceScopes(audience: string): Promise<string[]> {
    const client = await this.database.client.serviceClient.findUnique({
      where: { id: 'booking' },
    });
    const scopes = client?.scopes as Record<string, string[]> | undefined;
    return scopes?.[audience] ?? [];
  }
  createAdmin(email: string, displayName: string, password: string): Promise<User> {
    return this.create(email, displayName, password, 'ADMIN');
  }
  register(email: string, displayName: string, password: string): Promise<User> {
    return this.create(email, displayName, password, 'CUSTOMER');
  }
  createCustomer(actorUserId: string, email: string, displayName: string, password: string) {
    return this.create(email, displayName, password, 'CUSTOMER', actorUserId);
  }
  private async create(
    email: string,
    displayName: string,
    password: string,
    role: User['role'],
    actorUserId?: string,
  ): Promise<User> {
    try {
      const passwordHash = await wrapHash(password);
      return await this.database.client.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            id: randomUUID(),
            email,
            displayName,
            passwordHash,
            role,
          },
          select: publicUser,
        });
        if (actorUserId) await tx.identityAudit.create({
          data: { action: 'CUSTOMER_CREATED', actorUserId, userId: user.id },
        });
        return userView(user);
      });
    } catch (error) {
      if (sqlCode(error) === '23505')
        throw new ApiError(409, 'EMAIL_ALREADY_EXISTS', 'Email is already registered.');
      throw error;
    }
  }
  async get(id: string): Promise<User> {
    const user = await this.database.client.user.findUnique({ where: { id }, select: publicUser });
    if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found.');
    return userView(user);
  }
  async login(
    email: string,
    password: string,
  ): Promise<Session> {
    const found = await this.database.client.user.findUnique({ where: { email } });
    const valid = await verify(found?.passwordHash ?? (await this.unknownPasswordHash), password);
    if (!found || !valid)
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is invalid.');
    const user = userView({
      id: found.id,
      email: found.email,
      displayName: found.displayName,
      role: found.role,
    });
    const refresh = makeToken(),
      familyId = randomUUID();
    const sessionVersion = await this.database.client.$transaction(async (tx) => {
      const [current] = await tx.$queryRawUnsafe<
        { email: string; password_hash: string; account_state: string; session_version: number }[]
      >('SELECT email,password_hash,account_state,session_version FROM users WHERE id=$1::uuid FOR UPDATE', user.id);
      if (!current || current.email !== email || current.password_hash !== found.passwordHash)
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is invalid.');
      if (!canSignIn(current.account_state))
        throw new ApiError(403, 'ACCOUNT_LOCKED', 'The account is locked.');
      const [{ now }] = await tx.$queryRawUnsafe<{ now: Date }[]>(
        'SELECT clock_timestamp() AS now',
      );
      await tx.refreshFamily.create({
        data: {
          id: familyId,
          userId: user.id,
          expiresAt: new Date(now.getTime() + sessionSeconds * 1000),
        },
      });
      await tx.refreshToken.create({ data: { tokenHash: tokenHash(refresh), familyId } });
      await tx.identityAudit.create({ data: { action: 'LOGIN', userId: user.id, familyId } });
      return current.session_version;
    });
    return { user, refresh, maxAge: sessionSeconds * 1000, sessionVersion };
  }
  async changePassword(actor: Actor, currentPassword: string, newPassword: string) {
    const user = await this.database.client.user.findUnique({ where: { id: actor.id } });
    if (!user || !(await verify(user.passwordHash, currentPassword)))
      throw new ApiError(422, 'CURRENT_PASSWORD_INVALID', 'The current password is incorrect.');
    const passwordHash = await wrapHash(newPassword);
    await this.database.client.$transaction(async (tx) => {
      const update = await tx.user.updateMany({
        where: { id: actor.id, sessionVersion: actor.sessionVersion, passwordHash: user.passwordHash,
          accountState: { in: ['ACTIVE', 'LOCKING'] } },
        data: { passwordHash, sessionVersion: { increment: 1 } },
      });
      if (!update.count) throw new ApiError(401, 'SESSION_REVOKED', 'The session is no longer valid.');
      await tx.refreshFamily.updateMany({
        where: { userId: actor.id, revokedAt: null }, data: { revokedAt: new Date() },
      });
      await tx.identityAudit.create({
        data: { action: 'PASSWORD_CHANGED', userId: actor.id, actorUserId: actor.id },
      });
    });
  }
  async rotate(
    previous: string,
    revoke: boolean,
  ): Promise<Session | null> {
    const previousHash = tokenHash(previous);
    return this.database.client.$transaction(
      async (tx) => {
        const token = await tx.refreshToken.findUnique({ where: { tokenHash: previousHash } });
        if (!token) return null;
        // Serialize every refresh/revocation in the same family before reading token state.
        const [family] = await tx.$queryRawUnsafe<
          { id: string; user_id: string; revoked_at: Date | null; expires_at: Date }[]
        >(
          'SELECT id,user_id,revoked_at,expires_at FROM refresh_families WHERE id=$1::uuid FOR UPDATE',
          token.familyId,
        );
        if (!family || family.revoked_at) return null;
        const state = await tx.refreshToken.findUniqueOrThrow({
          where: { tokenHash: previousHash },
        });
        const [{ now }] = await tx.$queryRawUnsafe<{ now: Date }[]>(
          'SELECT clock_timestamp() AS now',
        );
        if (revoke || state.usedAt) {
          await tx.refreshFamily.update({ where: { id: family.id }, data: { revokedAt: now } });
          await tx.identityAudit.create({
            data: {
              action: revoke ? 'LOGOUT' : 'REFRESH_REUSE',
              userId: family.user_id,
              familyId: family.id,
            },
          });
          return null;
        }
        const maxAge = family.expires_at.getTime() - now.getTime();
        if (maxAge <= 0) return null;
        const { sessionVersion, accountState, ...user } = await tx.user.findUniqueOrThrow({
          where: { id: family.user_id },
          select: { ...publicUser, sessionVersion: true, accountState: true },
        });
        if (!canSignIn(accountState)) return null;
        const refresh = makeToken();
        await tx.refreshToken.update({ where: { tokenHash: previousHash }, data: { usedAt: now } });
        await tx.refreshToken.create({
          data: { tokenHash: tokenHash(refresh), familyId: family.id },
        });
        return { user: userView(user), refresh, maxAge, sessionVersion };
      },
      { maxWait: 2000, timeout: 10000 },
    );
  }
}

import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { adminUserSearch, adminUserUpdate, registration } from '../../contracts/identity';
import { uuid } from '../../contracts/http';
import { serviceUrl } from '../../platform/config';
import { sqlCode } from '../../platform/db';
import { ApiError } from '../../platform/http';
import { IdentityDatabase } from '../database/identity-database';
import { AuthService } from './auth.service';
import { UsersRepository } from './users.repository';

const select = { id: true, email: true, displayName: true, accountState: true, createdAt: true } as const;
const missing = () => new ApiError(404, 'NOT_FOUND', 'Customer not found.');
const unavailable = () => new ApiError(503, 'ACCOUNT_CHANGE_PENDING', 'Booking has not confirmed the account change. Retry the same operation.');
const inProgress = () => new ApiError(409, 'ACCOUNT_CHANGE_PENDING', 'A different account change is still pending.');
const gateResponse = z.object({
  data: z.object({
    version: z.number().int(), blocked: z.boolean(),
    blockingBookingId: uuid.nullable(), blockingState: z.string().nullable(),
  }),
});

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly database: IdentityDatabase,
    private readonly auth: AuthService,
    private readonly users: UsersRepository,
  ) {}

  async list({ q, state, page, pageSize }: z.infer<typeof adminUserSearch>) {
    const contains = q ? { contains: q, mode: 'insensitive' as const } : undefined;
    const where = {
      role: 'CUSTOMER',
      ...(state ? { accountState: state } : {}),
      ...(contains ? { OR: [{ email: contains }, { displayName: contains }] } : {}),
    };
    const [total, items] = await this.database.client.$transaction([
      this.database.client.user.count({ where }),
      this.database.client.user.findMany({
        where, select, skip: (page - 1) * pageSize, take: pageSize,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    ], { isolationLevel: 'RepeatableRead' });
    return { items, page, pageSize, total };
  }

  async detail(id: string) {
    const customer = await this.database.client.user.findFirst({ where: { id, role: 'CUSTOMER' }, select });
    if (!customer) throw missing();
    return customer;
  }

  async create(actorUserId: string, input: z.infer<typeof registration>) {
    const customer = await this.users.createCustomer(actorUserId, input.email, input.displayName, input.password);
    return this.detail(customer.id);
  }

  async update(id: string, actorUserId: string, input: z.infer<typeof adminUserUpdate>) {
    try {
      return await this.database.client.$transaction(async (tx) => {
        const result = await tx.user.updateMany({ where: { id, role: 'CUSTOMER' }, data: input });
        if (!result.count) throw missing();
        await tx.identityAudit.create({ data: { action: 'CUSTOMER_UPDATED', actorUserId, userId: id } });
        return tx.user.findUniqueOrThrow({ where: { id }, select });
      });
    } catch (error) {
      if (sqlCode(error) === '23505')
        throw new ApiError(409, 'EMAIL_ALREADY_EXISTS', 'Email is already registered.');
      throw error;
    }
  }

  async setLock(id: string, actorUserId: string, lock: boolean, reason: string) {
    const pending = lock ? 'LOCKING' : 'UNLOCKING';
    const finalState = lock ? 'LOCKED' : 'ACTIVE';
    const started = await this.database.client.$transaction(async (tx) => {
      await tx.$queryRawUnsafe('SELECT id FROM users WHERE id=$1::uuid FOR UPDATE', id);
      const customer = await tx.user.findFirst({ where: { id, role: 'CUSTOMER' }, select: { ...select, accountVersion: true } });
      if (!customer) throw missing();
      if (customer.accountState === finalState || customer.accountState === pending) return customer;
      if (customer.accountState !== (lock ? 'ACTIVE' : 'LOCKED')) throw inProgress();
      return tx.user.update({
        where: { id }, data: { accountState: pending, accountVersion: { increment: 1 } },
        select: { ...select, accountVersion: true },
      });
    });
    if (started.accountState === finalState) return this.detail(id);

    const gate = await this.updateGate(id, started.accountVersion, lock);
    const blockedByBooking = lock && !gate.blocked && gate.blockingBookingId !== null;
    if ((!blockedByBooking && gate.blocked !== lock) || (!lock && gate.blockingBookingId))
      throw unavailable();
    const next = blockedByBooking ? 'ACTIVE' : finalState;
    const result = await this.database.client.$transaction(async (tx) => {
      const changed = await tx.user.updateMany({
        where: { id, accountVersion: started.accountVersion, accountState: pending },
        data: {
          accountState: next,
          ...(next === 'LOCKED' ? { sessionVersion: { increment: 1 } } : {}),
        },
      });
      if (changed.count && !blockedByBooking) {
        if (lock) await tx.refreshFamily.updateMany({
          where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() },
        });
        await tx.identityAudit.create({
          data: { action: lock ? 'CUSTOMER_LOCKED' : 'CUSTOMER_UNLOCKED', actorUserId, userId: id, reason },
        });
      }
      const { accountVersion, ...customer } = await tx.user.findUniqueOrThrow({
        where: { id }, select: { ...select, accountVersion: true },
      });
      if (accountVersion !== started.accountVersion || customer.accountState !== next) throw inProgress();
      return customer;
    });
    if (blockedByBooking)
      throw new ApiError(409, 'ACTIVE_BOOKING_EXISTS', 'The customer still has an active booking.', [
        { bookingId: gate.blockingBookingId, state: gate.blockingState },
      ]);
    return result;
  }

  private async updateGate(id: string, version: number, blocked: boolean) {
    const token = await this.auth.accountGateToken();
    const response = await fetch(new URL('/internal/v1/booking/account-gates/' + id, serviceUrl('booking')), {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ version, blocked }),
      redirect: 'error',
      signal: AbortSignal.timeout(2500),
    }).catch(() => { throw unavailable(); });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      if (response.status === 409) throw inProgress();
      throw unavailable();
    }
    const parsed = gateResponse.safeParse(await response.json().catch(() => null));
    if (!parsed.success || parsed.data.data.version !== version) throw unavailable();
    return parsed.data.data;
  }
}

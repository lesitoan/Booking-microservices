import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { uuid } from '../../../../packages/contracts/http';
import { transaction } from '../../../../packages/technical/db';
import { ApiError, parse, reply } from '../../../../packages/technical/http';
import { enqueue } from '../../../../packages/technical/messaging';
import { profile } from '../../../../packages/technical/config';
import type { Transfer } from '../core/payment';
import { lockIntent, readAttempt } from './attempts';
import { decodeWebhook, type ProviderSetup } from './provider';
import { ProviderFailure, type RefundCall, type RefundInput } from './sepay-api';

type StoredTransfer = Transfer & { refundOutcome?: 'timeout-after-submit' | 'rejected' };
const bankAccountId = '9f840d38-9fa8-4c2f-86c1-abe450095e11';
const fixture = z.strictObject({
  fixtureId: uuid,
  transfer: z.record(z.string(), z.unknown()),
  refundOutcome: z.enum(['timeout-after-submit','rejected']).optional(),
});

export class TestProvider {
  constructor(private readonly pool: Pool) {}

  async transactions(query: Record<string, string>): Promise<{ rows: Transfer[]; cursor: string | undefined }> {
    const { rows } = await this.pool.query<{ transfer: StoredTransfer }>(
      'SELECT transfer FROM test_provider_transactions ORDER BY transfer->>\'bankTransactionAt\',id',
    );
    const from = query.transaction_date_from ? Date.parse(query.transaction_date_from.replace(' ', 'T') + '+07:00') : -Infinity;
    const to = query.transaction_date_to ? Date.parse(query.transaction_date_to.replace(' ', 'T') + '+07:00') : Infinity;
    const all = rows.map(item => item.transfer);
    const offset = query.since_id ? all.findIndex(item => item.providerId === query.since_id) + 1 : 0;
    const filtered = all.slice(offset).filter(item => (
      (!query.q || item.code === query.q) && (!query.reference_number || item.reference === query.reference_number) &&
      Date.parse(item.bankTransactionAt) >= from && Date.parse(item.bankTransactionAt) <= to
    ));
    return { rows: filtered, cursor: filtered.at(-1)?.providerId };
  }

  async refund(input: RefundInput): Promise<RefundCall> {
    const { rows: [record] } = await this.pool.query<{ transfer: StoredTransfer }>(
      'SELECT transfer FROM test_provider_transactions WHERE id=$1', [input.transactionId],
    );
    if (!record || record.transfer.amount !== input.amount) throw new ProviderFailure('INVALID_TEST_REFUND', true);
    if (input.providerId) {
      const found = await this.pool.query('SELECT id FROM test_provider_refunds WHERE id=$1 AND provider_key=$2', [input.providerId, input.key]);
      if (!found.rowCount) throw new ProviderFailure('TEST_REFUND_NOT_FOUND');
      return { providerId: input.providerId, state: record.transfer.refundOutcome === 'rejected' ? 'REJECTED' : 'SUCCEEDED' };
    }
    const { rows: [operation] } = await this.pool.query<{ id: string; calls: number; amount: string; transaction_id: string }>(
      'INSERT INTO test_provider_refunds(provider_key,id,transaction_id,amount) VALUES ($1,$2,$3,$4) ' +
      'ON CONFLICT(provider_key) DO UPDATE SET calls=test_provider_refunds.calls+1 RETURNING id,calls,amount::text,transaction_id',
      [input.key, randomUUID(), input.transactionId, input.amount],
    );
    if (operation.amount !== input.amount || operation.transaction_id !== input.transactionId) {
      throw new ProviderFailure('TEST_REFUND_KEY_CONFLICT');
    }
    if (operation.calls === 1 && record.transfer.refundOutcome === 'timeout-after-submit') throw new ProviderFailure('PROVIDER_TIMEOUT');
    return { providerId: operation.id, state: 'PENDING' };
  }
}

export function mountTestProvider(server: Express, pool: Pool, provider: ProviderSetup): void {
  if (profile() !== 'test' || provider.mode !== 'test') return;
  const requireTest = (authorization: string | undefined) => {
    if (!provider.authenticates(authorization)) throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid test credential.');
  };
  server.post('/test/v1/payment/transactions', async (request, response) => {
    requireTest(request.get('Authorization'));
    const input = parse(fixture, request.body);
    const transfer: StoredTransfer = { ...decodeWebhook(Buffer.from(JSON.stringify(input.transfer))),
      namespace: 'API', providerId: input.fixtureId, bankAccountId, refundOutcome: input.refundOutcome };
    await pool.query('INSERT INTO test_provider_transactions(id,transfer) VALUES ($1,$2) ON CONFLICT DO NOTHING',
      [input.fixtureId, JSON.stringify(transfer)]);
    reply(response, 201, { fixtureId: input.fixtureId });
  });
  server.post('/test/v1/payment/attempts/:id/decline', async (request, response) => {
    requireTest(request.get('Authorization'));
    const attemptId = parse(uuid, request.params.id);
    await transaction(pool, async db => {
      const attempt = await readAttempt(db, 'a.id', attemptId);
      if (!attempt) throw new ApiError(404, 'NOT_FOUND', 'Test attempt not found.');
      const lock = await lockIntent(db, attemptId, attempt.booking_id, attempt.saga_id);
      const current = await readAttempt(db, 'a.id', attemptId);
      if (current?.state === 'DECLINED_TEST') return;
      if (lock.instructions_closed || current?.state !== 'AWAITING_TRANSFER') {
        throw new ApiError(409, 'INVALID_STATE', 'Attempt cannot be declined.');
      }
      await db.query("UPDATE payment_attempts SET state='DECLINED_TEST',updated_at=clock_timestamp() WHERE id=$1", [attemptId]);
      await db.query('UPDATE payment_attempt_intents SET instructions_closed=true,updated_at=clock_timestamp() WHERE id=$1', [attemptId]);
      await enqueue(db, 'PaymentDeclined', 'decline:' + attemptId, {
        bookingId: attempt.booking_id, attemptId, reason: 'TEST_DECLINE', source: 'TEST_ADAPTER', final: true,
      }, { correlationId: attempt.saga_id, causationId: response.locals.correlationId });
    });
    reply(response, 202, { attemptId });
  });
}

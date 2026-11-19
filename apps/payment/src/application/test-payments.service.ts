import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '../../../../packages/technical/database';
import { z } from 'zod';
import { uuid } from '../../../../packages/contracts/http';
import { DATABASE } from '../../../../packages/technical/database';
import { transaction } from '../../../../packages/technical/db';
import { ApiError } from '../../../../packages/technical/http';
import { enqueue } from '../../../../packages/technical/messaging';
import { lockIntent, readAttempt } from '../data/attempts';
import { decodeWebhook } from '../data/provider';
export const fixture = z.strictObject({
  fixtureId: uuid,
  transfer: z.record(z.string(), z.unknown()),
  refundOutcome: z.enum(['timeout-after-submit', 'rejected']).optional(),
});
@Injectable()
export class TestPaymentsService {
  constructor(@Inject(DATABASE) private readonly pool: Database) {}
  async store(input: z.infer<typeof fixture>) {
    const transfer = {
      ...decodeWebhook(Buffer.from(JSON.stringify(input.transfer))),
      namespace: 'API',
      providerId: input.fixtureId,
      bankAccountId: '9f840d38-9fa8-4c2f-86c1-abe450095e11',
      refundOutcome: input.refundOutcome,
    };
    await this.pool.query(
      'INSERT INTO test_provider_transactions(id,transfer) VALUES ($1,$2) ON CONFLICT DO NOTHING',
      [input.fixtureId, JSON.stringify(transfer)],
    );
    return { fixtureId: input.fixtureId };
  }
  async decline(attemptId: string, correlationId: string) {
    await transaction(this.pool, async (db) => {
      const attempt = await readAttempt(db, 'a.id', attemptId);
      if (!attempt) throw new ApiError(404, 'NOT_FOUND', 'Test attempt not found.');
      const lock = await lockIntent(db, attemptId, attempt.booking_id, attempt.saga_id);
      const current = await readAttempt(db, 'a.id', attemptId);
      if (current?.state === 'DECLINED_TEST') return;
      if (lock.instructions_closed || current?.state !== 'AWAITING_TRANSFER') {
        throw new ApiError(409, 'INVALID_STATE', 'Attempt cannot be declined.');
      }
      await db.query(
        "UPDATE payment_attempts SET state='DECLINED_TEST',updated_at=clock_timestamp() WHERE id=$1",
        [attemptId],
      );
      await db.query(
        'UPDATE payment_attempt_intents SET instructions_closed=true,updated_at=clock_timestamp() WHERE id=$1',
        [attemptId],
      );
      await enqueue(
        db,
        'PaymentDeclined',
        'decline:' + attemptId,
        {
          bookingId: attempt.booking_id,
          attemptId,
          reason: 'TEST_DECLINE',
          source: 'TEST_ADAPTER',
          final: true,
        },
        { correlationId: attempt.saga_id, causationId: correlationId },
      );
    });

    return { attemptId };
  }
}

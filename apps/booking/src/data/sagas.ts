import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '../../../../packages/technical/database';
import type { z } from 'zod';
import type { adminSagaSearch } from '../../../../packages/contracts/booking';
import { DATABASE } from '../../../../packages/technical/database';
import { ApiError } from '../../../../packages/technical/http';

const sagaFields =
  's.id AS "sagaId",s.booking_id AS "bookingId",s.state,s.step_deadline AS deadline,' +
  's.version,s.updated_at AS "updatedAt",b.reason_code AS "reasonCode",b.created_at AS "createdAt"';

@Injectable()
export class SagaRepository {
  constructor(@Inject(DATABASE) private readonly pool: Database) {}

  async list({ page, pageSize, state }: z.infer<typeof adminSagaSearch>) {
    const {
      rows: [result],
    } = await this.pool.query<{ items: unknown[]; total: number }>(
      'WITH records AS MATERIALIZED (SELECT ' +
        sagaFields +
        ' FROM booking_sagas s JOIN bookings b ON b.id=s.booking_id' +
        ' WHERE ($1::text IS NULL OR s.state=$1)) SELECT (SELECT count(*)::int FROM records) AS total,' +
        'coalesce(jsonb_agg(to_jsonb(p) ORDER BY p."updatedAt" DESC),\'[]\') AS items ' +
        'FROM (SELECT * FROM records ORDER BY "updatedAt" DESC,"sagaId" LIMIT $2 OFFSET $3) p',
      [state ?? null, pageSize, (page - 1) * pageSize],
    );
    return { ...result, page, pageSize };
  }
  async detail(id: string) {
    const {
      rows: [data],
    } = await this.pool.query(
      'SELECT ' +
        sagaFields +
        ' FROM booking_sagas s JOIN bookings b ON b.id=s.booking_id WHERE s.id=$1',
      [id],
    );
    if (!data) throw new ApiError(404, 'NOT_FOUND', 'Saga not found.');
    const timeline = await this.pool.query(
      'SELECT kind,message_id AS "messageId",detail,recorded_at AS "recordedAt" FROM saga_steps WHERE saga_id=$1 ORDER BY id',
      [id],
    );
    const recovery = await this.pool.query(
      'SELECT id,receipt_id AS "receiptId",refund_id AS "refundId",state,updated_at AS "updatedAt" FROM booking_recovery WHERE booking_id=$1 ORDER BY updated_at,id',
      [data.bookingId],
    );
    return { ...data, timeline: timeline.rows, recovery: recovery.rows };
  }
}

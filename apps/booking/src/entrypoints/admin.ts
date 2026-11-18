import type { Express } from 'express';
import { adminRecover, adminSagaSearch } from '../../../../packages/contracts/booking';
import { uuid } from '../../../../packages/contracts/http';
import { actor } from '../../../../packages/technical/auth';
import { transaction } from '../../../../packages/technical/db';
import { ApiError, parse, reply } from '../../../../packages/technical/http';
import { idempotent, idempotencyKey, sendIdempotent } from '../../../../packages/technical/idempotency';
import { Bookings, readBooking, readSaga, save, step } from '../data/bookings';

const base = '/api/v1/admin/sagas';
const sagaFields = 's.id AS "sagaId",s.booking_id AS "bookingId",s.state,s.step_deadline AS deadline,' +
  's.version,s.updated_at AS "updatedAt",b.reason_code AS "reasonCode",b.created_at AS "createdAt"';
const missing = () => new ApiError(404, 'NOT_FOUND', 'Saga not found.');

export function mountSagaOperations(server: Express, bookings: Bookings): void {
  const pool = bookings.pool;
  server.get(base, async (request, response) => {
    await actor(request, 'ADMIN');
    const { page, pageSize, state } = parse(adminSagaSearch, request.query);
    const { rows: [result] } = await pool.query<{ items: unknown[]; total: number }>(
      'WITH records AS MATERIALIZED (SELECT ' + sagaFields + ' FROM booking_sagas s JOIN bookings b ON b.id=s.booking_id' +
      ' WHERE ($1::text IS NULL OR s.state=$1)) SELECT (SELECT count(*)::int FROM records) AS total,' +
      "coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.\"updatedAt\" DESC),'[]') AS items " +
      'FROM (SELECT * FROM records ORDER BY "updatedAt" DESC,"sagaId" LIMIT $2 OFFSET $3) p',
      [state ?? null, pageSize, (page - 1) * pageSize],
    );
    reply(response, 200, result.items, { total: result.total, page, pageSize });
  });
  server.get(base + '/:id', async (request, response) => {
    await actor(request, 'ADMIN');
    const id = parse(uuid, request.params.id);
    const { rows: [data] } = await pool.query(
      'SELECT ' + sagaFields + ' FROM booking_sagas s JOIN bookings b ON b.id=s.booking_id WHERE s.id=$1', [id],
    );
    if (!data) throw missing();
    const timeline = await pool.query('SELECT kind,message_id AS "messageId",detail,recorded_at AS "recordedAt" FROM saga_steps WHERE saga_id=$1 ORDER BY id', [id]);
    const recovery = await pool.query('SELECT id,receipt_id AS "receiptId",refund_id AS "refundId",state,updated_at AS "updatedAt" FROM booking_recovery WHERE booking_id=$1 ORDER BY updated_at,id', [data.bookingId]);
    reply(response, 200, { ...data, timeline: timeline.rows, recovery: recovery.rows });
  });
  server.post(base + '/:id/recover', async (request, response) => {
    const admin = await actor(request, 'ADMIN');
    const resource = parse(uuid, request.params.id);
    const key = idempotencyKey(request);
    const input = parse(adminRecover, request.body);
    const correlationId: string = response.locals.correlationId;
    const value = await transaction(pool, db => idempotent(db, {
      actorId: admin.id, operation: 'recoverSaga', resource, key, correlationId,
    }, input, async () => {
      const { rows: [relation] } = await db.query<{ booking_id: string }>('SELECT booking_id FROM booking_sagas WHERE id=$1', [resource]);
      if (!relation) throw missing();
      const booking = await readBooking(db, relation.booking_id, true);
      const saga = await readSaga(db, booking.id);
      if (saga.version !== input.expectedVersion) throw new ApiError(409, 'VERSION_CONFLICT', 'Saga version has changed.');
      const commandIds = await bookings.recover(db, booking, saga, correlationId);
      await step(db, saga.id, 'ADMIN_RECOVER', undefined, { reason: input.reason, commandIds });
      await db.query("INSERT INTO booking_audit(actor_id,saga_id,operation,reason,result) VALUES ($1,$2,'RECOVER',$3,'ACCEPTED')",
        [admin.id, saga.id, input.reason]);
      await save(db, booking, saga);
      return { status: 202, data: { sagaId: saga.id, state: saga.state, commandIds } };
    }));
    sendIdempotent(response, value);
  });
}

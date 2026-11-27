import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import type {
  adminCancelConfirmed,
  adminDecideCancellation,
  stayAdminSearch,
  requestConfirmedCancellation,
} from '../../contracts/booking';
import { cancellationRefundAmount, customerRefundPercent } from '../../domain/stay';
import type { SqlSession } from '../../platform/database';
import { transaction } from '../../platform/db';
import { ApiError } from '../../platform/http';
import { idempotent, type MutationContext } from '../../platform/idempotency';
import { BookingWorkflowService } from '../workflow/booking-workflow.service';
import {
  dbNow,
  notFound,
  project,
  readBooking,
  readSaga,
  type Booking,
} from '../workflow/bookings.repository';
import { latestCancellation } from '../workflow/cancellations.repository';
import { startConfirmedCancellation } from '../workflow/confirmed-cancellation';

const invalid = () =>
  new ApiError(409, 'INVALID_STATE', 'This booking does not allow the requested operation.');
const pending = () =>
  new ApiError(409, 'CANCELLATION_PENDING', 'A cancellation request is awaiting a decision.');
const views = {
  ARRIVING_TODAY:
    'b.checked_in_at IS NULL AND b.scheduled_check_in_at >= bounds.start_at AND b.scheduled_check_in_at < bounds.end_at',
  IN_HOUSE: 'b.checked_in_at IS NOT NULL AND b.checked_out_at IS NULL',
  DEPARTING_TODAY:
    'b.checked_in_at IS NOT NULL AND b.checked_out_at IS NULL AND b.scheduled_check_out_at >= bounds.start_at AND b.scheduled_check_out_at < bounds.end_at',
  CANCELLATION_REQUESTS:
    "EXISTS (SELECT 1 FROM booking_cancellations c WHERE c.booking_id=b.id AND c.status='PENDING')",
} as const;

@Injectable()
export class StayOperationsService {
  constructor(private readonly workflow: BookingWorkflowService) {}

  private mutate(
    id: string,
    operation: string,
    input: unknown,
    context: MutationContext,
    work: (db: SqlSession, booking: Booking) => Promise<unknown>,
  ) {
    return transaction(this.workflow.pool, (db) =>
      idempotent(db, { ...context, operation, resource: id }, input, async () => ({
        status: 200,
        data: await work(db, await readBooking(db, id, true)),
      })),
    );
  }

  request(id: string, input: z.infer<typeof requestConfirmedCancellation>, context: MutationContext) {
    return this.mutate(id, 'requestBookingCancellation', input, context, async (db, booking) => {
      if (booking.owner_id !== context.actorId) throw notFound();
      if (booking.state !== 'CONFIRMED' || booking.checked_in_at || !booking.receipt_id)
        throw invalid();
      if ((await latestCancellation(db, id))?.status === 'PENDING') throw pending();
      const at = await dbNow(db);
      const percent = customerRefundPercent(booking.scheduled_check_in_at, at);
      if (percent === null)
        throw new ApiError(
          409,
          'CANCELLATION_WINDOW_CLOSED',
          'The cancellation deadline has passed.',
        );
      if (percent !== input.expectedRefundPercent) {
        throw new ApiError(409, 'CANCELLATION_TERMS_CHANGED', 'The refund amount changed. Review the current amount before sending the request.');
      }
      const cancellationId = randomUUID();
      await db.query(
        "INSERT INTO booking_cancellations(id,booking_id,requested_by,source,requested_at,reason,status,refund_percent,refund_amount) VALUES ($1,$2,$3,'CUSTOMER',$4,$5,'PENDING',$6,$7)",
        [
          cancellationId,
          id,
          context.actorId,
          at,
          input.reason ?? null,
          percent,
          cancellationRefundAmount(booking.snapshot.totalAmount, percent),
        ],
      );
      return { bookingId: id, cancellationId };
    });
  }

  decide(
    id: string,
    cancellationId: string,
    input: z.infer<typeof adminDecideCancellation>,
    context: MutationContext,
  ) {
    return this.mutate(
      id,
      'decideBookingCancellation',
      { cancellationId, ...input },
      context,
      async (db, booking) => {
        const request = await latestCancellation(db, id);
        if (
          request?.id !== cancellationId ||
          request.status !== 'PENDING' ||
          booking.state !== 'CONFIRMED' ||
          booking.checked_in_at
        ) {
          throw invalid();
        }
        const saga = await readSaga(db, id);
        const status = input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
        await db.query(
          'UPDATE booking_cancellations SET status=$2,decided_by=$3,decided_at=clock_timestamp(),decision_reason=$4 WHERE id=$1',
          [cancellationId, status, context.actorId, input.reason ?? null],
        );
        await this.audit(
          db,
          context.actorId,
          saga.id,
          'DECIDE_CANCELLATION',
          input.reason ?? 'CUSTOMER_REQUEST',
          status,
        );
        if (status === 'APPROVED')
          await startConfirmedCancellation(
            db,
            booking,
            saga,
            cancellationId,
            context.correlationId,
          );
        return { bookingId: id, cancellationId };
      },
    );
  }

  cancel(id: string, input: z.infer<typeof adminCancelConfirmed>, context: MutationContext) {
    return this.mutate(id, 'adminCancelConfirmedBooking', input, context, async (db, booking) => {
      if (
        booking.state !== 'CONFIRMED' ||
        booking.checked_in_at ||
        (input.refundPercent > 0 && !booking.receipt_id)
      )
        throw invalid();
      if ((await latestCancellation(db, id))?.status === 'PENDING') throw pending();
      const cancellationId = randomUUID();
      const at = await dbNow(db);
      const saga = await readSaga(db, id);
      await db.query(
        "INSERT INTO booking_cancellations(id,booking_id,requested_by,source,requested_at,reason,status,refund_percent,refund_amount,decided_by,decided_at,decision_reason) VALUES($1,$2,$3,'ADMIN',$4,$5,'APPROVED',$6,$7,$3,$4,$5)",
        [
          cancellationId,
          id,
          context.actorId,
          at,
          input.reason,
          input.refundPercent,
          cancellationRefundAmount(booking.snapshot.totalAmount, input.refundPercent),
        ],
      );
      await this.audit(
        db,
        context.actorId,
        saga.id,
        'CANCEL_CONFIRMED_BOOKING',
        input.reason,
        'APPROVED',
      );
      await startConfirmedCancellation(db, booking, saga, cancellationId, context.correlationId);
      return { bookingId: id, cancellationId };
    });
  }

  record(
    id: string,
    operation: 'CHECK_IN' | 'CHECK_OUT',
    context: MutationContext,
    input?: { code: string },
  ) {
    return this.mutate(id, operation, input ?? {}, context, async (db, booking) => {
      if (booking.state !== 'CONFIRMED') throw invalid();
      const at = await dbNow(db);
      const checkIn = operation === 'CHECK_IN';
      if (checkIn) {
        if (
          booking.checked_in_at ||
          at < booking.scheduled_check_in_at ||
          at >= booking.scheduled_check_out_at
        )
          throw invalid();
        if ((await latestCancellation(db, id))?.status === 'PENDING') throw pending();
        if (!booking.check_in_code || booking.check_in_code !== input?.code)
          throw new ApiError(422, 'CHECK_IN_CODE_INVALID', 'The check-in code is incorrect.');
      } else if (!booking.checked_in_at || booking.checked_out_at) {
        throw invalid();
      }
      const update = checkIn ? 'checked_in_at=$2,check_in_code=NULL' : 'checked_out_at=$2';
      await db.query(
        'UPDATE bookings SET ' + update + ',version=version+1,updated_at=$2 WHERE id=$1',
        [id, at],
      );
      const saga = await readSaga(db, id);
      await this.audit(db, context.actorId, saga.id, operation, 'FRONT_DESK', 'RECORDED');
      return { bookingId: id };
    });
  }

  async list(query: z.infer<typeof stayAdminSearch>) {
    const where = "b.state='CONFIRMED' AND " + views[query.view];
    const bounds =
      "CROSS JOIN (SELECT local_day AT TIME ZONE 'Asia/Ho_Chi_Minh' AS start_at, (local_day + interval '1 day') AT TIME ZONE 'Asia/Ho_Chi_Minh' AS end_at FROM (SELECT date_trunc('day',clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh') AS local_day) d) bounds";
    const from = ' FROM bookings b ' + bounds + ' WHERE ' + where;
    const { page, pageSize } = query;
    return transaction(this.workflow.pool, async (db) => {
      const count = await db.query<{ total: number }>('SELECT count(*)::int AS total' + from);
      const { rows } = await db.query<Booking>(
        'SELECT b.*' + from + ' ORDER BY b.scheduled_check_in_at,b.id LIMIT $1 OFFSET $2',
        [pageSize, (page - 1) * pageSize],
      );
      return { items: rows.map(project), total: count.rows[0].total, page, pageSize };
    });
  }

  async calendarStatus(bookingIds: string[]) {
    const { rows } = await this.workflow.pool.query<{
      bookingId: string;
      status: 'UPCOMING' | 'DUE' | 'IN_HOUSE' | 'CHECKED_OUT';
    }>(
      `SELECT id AS "bookingId", CASE
        WHEN checked_out_at IS NOT NULL THEN 'CHECKED_OUT'
        WHEN checked_in_at IS NOT NULL THEN 'IN_HOUSE'
        WHEN scheduled_check_in_at <= statement_timestamp() THEN 'DUE'
        ELSE 'UPCOMING'
      END AS status FROM bookings WHERE id=ANY($1::uuid[]) AND confirmed_at IS NOT NULL`,
      [bookingIds],
    );
    return rows;
  }

  private async audit(
    db: SqlSession,
    actor: string,
    saga: string,
    operation: string,
    reason: string,
    result: string,
  ) {
    await db.query(
      'INSERT INTO booking_audit(actor_id,saga_id,operation,reason,result) VALUES ($1,$2,$3,$4,$5)',
      [actor, saga, operation, reason, result],
    );
  }
}

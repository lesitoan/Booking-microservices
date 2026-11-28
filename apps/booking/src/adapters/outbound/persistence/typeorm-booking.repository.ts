import { Inject, Injectable } from '@nestjs/common';
import type {
  AccountGateResult,
  BookingRepositoryPort,
  CalendarStayStatus,
  StayAdminView,
} from '../../../application/ports/booking-repository.port';
import type { TransactionContext } from '../../../application/ports/unit-of-work.port';
import type { BookingProps, BookingState, QuoteSnapshot } from '../../../domain/booking';
import type { SagaProps } from '../../../domain/booking-saga';
import { BookingEntity, BookingSagaEntity } from '../../../modules/database/entities';
import { assertOwnerCanBook, setOwnerGate } from '../../../modules/workflow/account-booking-gate';
import { DATABASE, type Database } from '../../../platform/database';
import { ApiError } from '../../../platform/http';
import { ormManager } from '../../../platform/typeorm-database';
import { sessionOrPool, unwrapSqlSession } from './session-context';

const stayViews: Record<StayAdminView, string> = {
  ARRIVING_TODAY:
    'b.checked_in_at IS NULL AND b.scheduled_check_in_at >= bounds.start_at AND b.scheduled_check_in_at < bounds.end_at',
  IN_HOUSE: 'b.checked_in_at IS NOT NULL AND b.checked_out_at IS NULL',
  DEPARTING_TODAY:
    'b.checked_in_at IS NOT NULL AND b.checked_out_at IS NULL AND b.scheduled_check_out_at >= bounds.start_at AND b.scheduled_check_out_at < bounds.end_at',
  CANCELLATION_REQUESTS:
    "EXISTS (SELECT 1 FROM booking_cancellations c WHERE c.booking_id=b.id AND c.status='PENDING')",
};

@Injectable()
export class TypeOrmBookingRepositoryAdapter implements BookingRepositoryPort {
  constructor(@Inject(DATABASE) private readonly pool: Database) {}

  assertOwnerCanBook(tx: TransactionContext, ownerId: string): Promise<void> {
    return assertOwnerCanBook(unwrapSqlSession(tx), ownerId);
  }

  setOwnerGate(
    tx: TransactionContext,
    ownerId: string,
    version: number,
    blocked: boolean,
  ): Promise<AccountGateResult> {
    return setOwnerGate(unwrapSqlSession(tx), ownerId, version, blocked);
  }

  async insertPendingHold(
    tx: TransactionContext,
    record: {
      id: string;
      ownerId: string;
      quoteId: string;
      reservationId: string;
      roomId: string;
      attemptId: string;
      snapshot: QuoteSnapshot;
      scheduledCheckInAt: Date;
      scheduledCheckOutAt: Date;
    },
  ): Promise<boolean> {
    const inserted = await ormManager(unwrapSqlSession(tx))
      .getRepository(BookingEntity)
      .createQueryBuilder()
      .insert()
      .values({
        id: record.id,
        owner_id: record.ownerId,
        quote_id: record.quoteId,
        reservation_id: record.reservationId,
        room_id: record.roomId,
        attempt_id: record.attemptId,
        snapshot: record.snapshot,
        scheduled_check_in_at: record.scheduledCheckInAt,
        scheduled_check_out_at: record.scheduledCheckOutAt,
        state: 'PENDING_HOLD',
      })
      .orIgnore()
      .returning('id')
      .execute();
    return inserted.raw.length > 0;
  }

  async findById(id: string, tx?: TransactionContext, forUpdate = false): Promise<BookingProps> {
    const query = ormManager(sessionOrPool(this.pool, tx))
      .getRepository(BookingEntity)
      .createQueryBuilder('booking')
      .where('booking.id = :id', { id });
    if (forUpdate) query.setLock('pessimistic_write');
    const booking = await query.getOne();
    if (!booking) throw new ApiError(404, 'NOT_FOUND', 'Booking not found.');
    return booking as BookingProps;
  }

  async saveBookingAndSaga(
    tx: TransactionContext,
    booking: BookingProps,
    saga: SagaProps,
  ): Promise<void> {
    const manager = ormManager(unwrapSqlSession(tx));
    await manager.getRepository(BookingEntity).update(
      { id: booking.id },
      {
        state: booking.state,
        reason_code: booking.reason_code,
        hold_expires_at: booking.hold_expires_at,
        reservation_version: booking.reservation_version,
        attempt_requested: booking.attempt_requested,
        allocation_id: booking.allocation_id,
        receipt_id: booking.receipt_id,
        financial_issues: booking.financial_issues,
        reservation_proof: booking.reservation_proof,
        instructions_closed: booking.instructions_closed,
        confirmed_at: booking.confirmed_at,
        version: () => 'version + 1',
        updated_at: () => 'clock_timestamp()',
      },
    );
    await manager.getRepository(BookingSagaEntity).update(
      { id: saga.id },
      {
        state: saga.state,
        step_deadline: saga.step_deadline,
        version: () => 'version + 1',
        updated_at: () => 'clock_timestamp()',
      },
    );
  }

  async listByOwner(
    ownerId: string,
    query: { state?: BookingState; page: number; pageSize: number },
  ): Promise<{ items: BookingProps[]; total: number }> {
    const { state, page, pageSize } = query;
    const [records, total] = await ormManager(this.pool)
      .getRepository(BookingEntity)
      .findAndCount({
        where: { owner_id: ownerId, ...(state ? { state } : {}) },
        order: { created_at: 'DESC', id: 'ASC' },
        take: pageSize,
        skip: (page - 1) * pageSize,
      });
    return { items: records as BookingProps[], total };
  }

  async listAdminStays(
    tx: TransactionContext,
    query: { view: StayAdminView; page: number; pageSize: number },
  ): Promise<{ items: BookingProps[]; total: number }> {
    const db = unwrapSqlSession(tx);
    const where = "b.state='CONFIRMED' AND " + stayViews[query.view];
    const bounds =
      "CROSS JOIN (SELECT local_day AT TIME ZONE 'Asia/Ho_Chi_Minh' AS start_at, (local_day + interval '1 day') AT TIME ZONE 'Asia/Ho_Chi_Minh' AS end_at FROM (SELECT date_trunc('day',clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh') AS local_day) d) bounds";
    const from = ' FROM bookings b ' + bounds + ' WHERE ' + where;
    const count = await db.query<{ total: number }>('SELECT count(*)::int AS total' + from);
    const { rows } = await db.query<BookingProps>(
      'SELECT b.*' + from + ' ORDER BY b.scheduled_check_in_at,b.id LIMIT $1 OFFSET $2',
      [query.pageSize, (query.page - 1) * query.pageSize],
    );
    return { items: rows, total: count.rows[0].total };
  }

  async readCalendarStatuses(bookingIds: string[]): Promise<CalendarStayStatus[]> {
    const { rows } = await this.pool.query<CalendarStayStatus>(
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

  async recordFrontDeskOperation(
    tx: TransactionContext,
    bookingId: string,
    operation: 'CHECK_IN' | 'CHECK_OUT',
    at: Date,
  ): Promise<void> {
    const update =
      operation === 'CHECK_IN' ? 'checked_in_at=$2,check_in_code=NULL' : 'checked_out_at=$2';
    await unwrapSqlSession(tx).query(
      'UPDATE bookings SET ' + update + ',version=version+1,updated_at=$2 WHERE id=$1',
      [bookingId, at],
    );
  }

  async recordAudit(
    tx: TransactionContext,
    entry: {
      actorId: string;
      sagaId: string;
      operation: string;
      reason: string;
      result: string;
    },
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      'INSERT INTO booking_audit(actor_id,saga_id,operation,reason,result) VALUES ($1,$2,$3,$4,$5)',
      [entry.actorId, entry.sagaId, entry.operation, entry.reason, entry.result],
    );
  }
}

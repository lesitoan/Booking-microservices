import { ormManager } from '../../platform/typeorm-database';
import { BookingEntity, BookingSagaEntity, SagaStepEntity } from '../database/entities';

import type { SqlSession } from '../../platform/database';
import type { BookingState } from '../../contracts/booking';
import { type Payload } from '../../contracts/events/messages';

import { ApiError } from '../../platform/http';
import { fingerprint } from '../../platform/idempotency';

import { allowedActions, type QuoteSnapshot, type SagaState } from '../../domain/booking';

export type Booking = {
  id: string;
  owner_id: string;
  quote_id: string;
  reservation_id: string;
  room_id: string;
  attempt_id: string;
  snapshot: QuoteSnapshot;
  state: BookingState;
  reason_code: string | null;
  hold_expires_at: Date | null;
  reservation_version: number | null;
  attempt_requested: boolean;
  allocation_id: string | null;
  receipt_id: string | null;
  financial_issues: { reviewId: string; reason: string }[];
  reservation_proof: Payload<'RefundReceipt'>['reservationClosedProof'] | null;
  instructions_closed: boolean;
  confirmed_at: Date | null;
  scheduled_check_in_at: Date;
  scheduled_check_out_at: Date;
  checked_in_at: Date | null;
  checked_out_at: Date | null;
  check_in_code: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
};
export type Saga = { id: string; state: SagaState; step_deadline: Date | null; version: number };
export const bookingPath = '/api/v1/bookings';
export const notFound = () => new ApiError(404, 'NOT_FOUND', 'Booking not found.');

export async function readBooking(db: SqlSession, id: string, lock = false): Promise<Booking> {
  const query = ormManager(db)
    .getRepository(BookingEntity)
    .createQueryBuilder('booking')
    .where('booking.id = :id', { id });
  if (lock) query.setLock('pessimistic_write');
  const booking = await query.getOne();
  if (!booking) throw notFound();
  return booking;
}

export async function dbNow(db: SqlSession): Promise<Date> {
  return (await db.query<{ now: Date }>('SELECT clock_timestamp() AS now')).rows[0].now;
}

export function project(booking: Booking) {
  const {
    ownerId: _owner,
    availabilityGuaranteed: _availability,
    expiresAt: _expiry,
    ...snapshot
  } = booking.snapshot;
  return {
    bookingId: booking.id,
    reservationId: booking.reservation_id,
    snapshot,
    state: booking.state,
    reasonCode: booking.reason_code,
    holdExpiresAt: booking.hold_expires_at?.toISOString() ?? null,
    attemptId: booking.attempt_requested ? booking.attempt_id : null,
    confirmedAt: booking.confirmed_at?.toISOString() ?? null,
    scheduledCheckInAt: booking.scheduled_check_in_at.toISOString(),
    scheduledCheckOutAt: booking.scheduled_check_out_at.toISOString(),
    checkedInAt: booking.checked_in_at?.toISOString() ?? null,
    checkedOutAt: booking.checked_out_at?.toISOString() ?? null,
    financialSummary: {
      allocationId: booking.allocation_id,
      issues: booking.financial_issues,
      updatedAt: booking.updated_at,
    },
    allowedActions: allowedActions(booking.state, booking.attempt_requested),
    version: booking.version,
    createdAt: booking.created_at,
    updatedAt: booking.updated_at,
  };
}

export async function step(
  db: SqlSession,
  sagaId: string,
  kind: string,
  messageId?: string,
  detail: unknown = {},
) {
  await ormManager(db)
    .getRepository(SagaStepEntity)
    .createQueryBuilder()
    .insert()
    .values({
      saga_id: sagaId,
      kind,
      message_id: messageId ?? null,
      detail: detail as Record<string, unknown>,
    })
    .orIgnore()
    .execute();
}

export async function readSaga(db: SqlSession, bookingId: string): Promise<Saga> {
  return ormManager(db)
    .getRepository(BookingSagaEntity)
    .createQueryBuilder('saga')
    .where('saga.booking_id = :bookingId', { bookingId })
    .setLock('pessimistic_write')
    .getOneOrFail();
}

export async function save(db: SqlSession, booking: Booking, saga: Saga): Promise<void> {
  const manager = ormManager(db);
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

export function matches(booking: Booking, held: Payload<'RoomHeld'>): boolean {
  const { ownerId, nights, totalAmount, guestCount, nightlyPrices, currency, checkIn, checkOut } =
    booking.snapshot;
  return (
    held.ownerId === ownerId &&
    held.quoteId === booking.quote_id &&
    held.roomId === booking.room_id &&
    held.stay.checkIn === checkIn &&
    held.stay.checkOut === checkOut &&
    held.guestCount === guestCount &&
    fingerprint(held.snapshot) === fingerprint({ nights, totalAmount, currency, nightlyPrices })
  );
}

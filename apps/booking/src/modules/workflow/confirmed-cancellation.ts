import type { SqlSession } from '../../platform/database';
import { ApiError } from '../../platform/http';
import { enqueue } from '../../platform/messaging';
import type { Message } from '../../contracts/events/messages';
import { save, step, type Booking, type Saga } from './bookings.repository';
import { latestCancellation, type Cancellation } from './cancellations.repository';

export const confirmedCancellationReason = 'CONFIRMED_BOOKING_CANCELLED';
const refundKey = (id: string) => 'confirmed-cancel:' + id;

export async function startConfirmedCancellation(
  db: SqlSession,
  booking: Booking,
  saga: Saga,
  cancellationId: string,
  cause: string,
): Promise<void> {
  if (saga.state !== 'COMPLETED' || booking.reservation_version === null) {
    throw new ApiError(
      409,
      'INVALID_STATE',
      'The confirmed reservation is not ready for cancellation.',
    );
  }
  booking.state = 'CANCELLING';
  booking.reason_code = confirmedCancellationReason;
  saga.state = 'COMPENSATING';
  saga.step_deadline = null;
  const command = await enqueue(
    db,
    'CancelConfirmedReservation',
    'cancel-confirmed:' + cancellationId,
    {
      bookingId: booking.id,
      roomId: booking.room_id,
      reservationId: booking.reservation_id,
      cancellationId,
      expectedVersion: booking.reservation_version,
    },
    { correlationId: saga.id, causationId: cause },
  );
  await step(db, saga.id, 'CancelConfirmedReservation.v1', command, { cancellationId });
  await save(db, booking, saga);
}

export async function handleConfirmedCancellation(
  db: SqlSession,
  booking: Booking,
  saga: Saga,
  message: Message,
): Promise<string[]> {
  switch (message.type) {
    case 'ConfirmedReservationCancelled.v1':
    case 'ConfirmedReservationCancellationRejected.v1': {
      const cancellation = await latestCancellation(db, booking.id);
      if (
        booking.state !== 'CANCELLING' ||
        saga.state !== 'COMPENSATING' ||
        cancellation?.status !== 'APPROVED' ||
        message.payload.cancellationId !== cancellation.id ||
        message.payload.roomId !== booking.room_id
      )
        return [];
      if (message.type === 'ConfirmedReservationCancellationRejected.v1') {
        booking.state = 'MANUAL_REVIEW';
        saga.state = 'NEEDS_ATTENTION';
        await save(db, booking, saga);
        return [];
      }
      if (message.payload.version !== (booking.reservation_version ?? 0) + 1) {
        throw Error('Reservation cancellation version mismatch');
      }
      booking.state = 'CANCELLED';
      booking.reservation_version = message.payload.version;
      if (cancellation.refund_percent === 0) {
        saga.state = 'COMPENSATED';
        await save(db, booking, saga);
        return [];
      }
      if (!booking.receipt_id) throw Error('Confirmed cancellation receipt missing');
      const command = await enqueue(
        db,
        'RefundCancelledBooking',
        'refund:' + refundKey(cancellation.id),
        {
          bookingId: booking.id,
          receiptId: booking.receipt_id,
          cancellationId: cancellation.id,
          compensationKey: refundKey(cancellation.id),
          refundPercent: cancellation.refund_percent,
          amount: cancellation.refund_amount,
          currency: 'VND',
          reservationClosedProof: {
            source: 'inventory',
            closure: 'RELEASED',
            reservationId: booking.reservation_id,
            bookingId: booking.id,
            version: message.payload.version,
            observedAt: message.payload.observedAt,
            resultMessageId: message.messageId,
          },
        },
        { correlationId: saga.id, causationId: message.messageId },
      );
      await db.query("UPDATE booking_cancellations SET refund_state='PENDING' WHERE id=$1", [
        cancellation.id,
      ]);
      await step(db, saga.id, 'RefundCancelledBooking.v1', command, {
        cancellationId: cancellation.id,
      });
      saga.state = 'WAIT_REFUND';
      await save(db, booking, saga);
      return [command];
    }
    case 'RefundPending.v1':
    case 'RefundSucceeded.v1':
    case 'RefundRequiresAttention.v1': {
      const cancellation = await latestCancellation(db, booking.id);
      if (
        booking.state !== 'CANCELLED' ||
        !cancellation?.refund_state ||
        cancellation.refund_state === 'SUCCEEDED' ||
        message.payload.compensationKey !== refundKey(cancellation.id) ||
        message.payload.receiptId !== booking.receipt_id ||
        (cancellation.refund_id && message.payload.refundId !== cancellation.refund_id)
      )
        return [];
      let state: Cancellation['refund_state'] = cancellation.refund_state;
      if (message.type === 'RefundSucceeded.v1') {
        if (message.payload.amount !== cancellation.refund_amount)
          throw Error('Refund amount mismatch');
        state = 'SUCCEEDED';
        saga.state = 'COMPENSATED';
      } else if (message.type === 'RefundRequiresAttention.v1') {
        state = 'REQUIRES_ATTENTION';
        saga.state = 'NEEDS_ATTENTION';
      }
      await db.query('UPDATE booking_cancellations SET refund_state=$2,refund_id=$3 WHERE id=$1', [
        cancellation.id,
        state,
        message.payload.refundId,
      ]);
      await save(db, booking, saga);
      return [];
    }
    default:
      return [];
  }
}

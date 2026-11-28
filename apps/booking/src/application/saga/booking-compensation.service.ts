import type { Message } from '../../contracts/events/messages';
import { BookingAggregate } from '../../domain/booking';
import {
  BookingSagaAggregate,
  confirmedCancelRefundKey,
  confirmedCancellationReason,
} from '../../domain/booking-saga';
import { DomainError } from '../../domain/errors';
import type { BookingRepositoryPort } from '../ports/booking-repository.port';
import type { CancellationRepositoryPort } from '../ports/cancellation-repository.port';
import type { CommandOutboxPort } from '../ports/command-outbox.port';
import type { RecoveryRepositoryPort } from '../ports/recovery-repository.port';
import type { SagaRepositoryPort } from '../ports/saga-repository.port';
import type { TransactionContext } from '../ports/unit-of-work.port';

export class BookingCompensationService {
  constructor(
    private readonly bookings: BookingRepositoryPort,
    private readonly sagas: SagaRepositoryPort,
    private readonly cancellations: CancellationRepositoryPort,
    private readonly recoveries: RecoveryRepositoryPort,
    private readonly outbox: CommandOutboxPort,
  ) {}

  async compensate(
    tx: TransactionContext,
    booking: BookingAggregate,
    saga: BookingSagaAggregate,
    reason: string,
    causationId?: string,
  ): Promise<string[]> {
    booking.startCompensation(reason);
    saga.startCompensating();
    const context = { correlationId: saga.props.id, causationId };
    const release = await this.outbox.enqueue(
      tx,
      'ReleaseReservation',
      'release:' + booking.props.reservation_id,
      {
        bookingId: booking.props.id,
        reservationId: booking.props.reservation_id,
        roomId: booking.props.room_id,
        quoteId: booking.props.quote_id,
        reason,
      },
      context,
    );
    const close = await this.outbox.enqueue(
      tx,
      'ClosePaymentAttempt',
      'close:' + booking.props.attempt_id,
      { bookingId: booking.props.id, attemptId: booking.props.attempt_id, reason },
      context,
    );
    await this.sagas.appendStep(tx, saga.props.id, 'ReleaseReservation.v1', release, { reason });
    await this.sagas.appendStep(tx, saga.props.id, 'ClosePaymentAttempt.v1', close, { reason });
    return [release, close];
  }

  async issuePendingRefunds(
    tx: TransactionContext,
    booking: BookingAggregate,
    saga: BookingSagaAggregate,
  ): Promise<string[]> {
    if (
      booking.props.state === 'CONFIRMED' ||
      !booking.props.reservation_proof ||
      !booking.props.instructions_closed
    ) {
      return [];
    }
    const proof = booking.props.reservation_proof;
    const works = await this.recoveries.lockWaitCloseRecoveries(tx, booking.props.id);
    const messages: string[] = [];
    for (const work of works) {
      const messageId = await this.outbox.enqueue(
        tx,
        'RefundReceipt',
        'refund:' + work.compensation_key,
        {
          bookingId: booking.props.id,
          recoveryWorkflowId: work.id,
          receiptId: work.receipt_id,
          compensationKey: work.compensation_key,
          amount: work.amount,
          currency: 'VND',
          reason: booking.props.reason_code ?? 'LATE_PAYMENT',
          reservationClosedProof: proof,
        },
        { correlationId: saga.props.id, causationId: proof.resultMessageId },
      );
      messages.push(messageId);
      await this.recoveries.markRecoveryRefundDispatched(tx, work.id, proof);
      await this.sagas.appendStep(tx, saga.props.id, 'RefundReceipt.v1', messageId, {
        receiptId: work.receipt_id,
        recoveryWorkflowId: work.id,
      });
    }
    if (messages.length) {
      booking.props.state = 'REFUND_PENDING';
      if (saga.props.state === 'COMPENSATING') saga.markWaitRefund();
    }
    return messages;
  }

  async completeClosure(
    tx: TransactionContext,
    booking: BookingAggregate,
    saga: BookingSagaAggregate,
  ): Promise<string[]> {
    if (saga.props.state === 'COMPENSATING' && booking.props.receipt_id) {
      await this.recoveries.stageRecovery(
        tx,
        booking.props.id,
        booking.props.receipt_id,
        booking.props.snapshot.totalAmount,
      );
    }
    const refunds = await this.issuePendingRefunds(tx, booking, saga);
    if (refunds.length) return refunds;
    if (
      saga.props.state === 'COMPENSATING' &&
      booking.props.reservation_proof &&
      booking.props.instructions_closed &&
      !booking.props.receipt_id
    ) {
      const mismatch = booking.props.reason_code === 'QUOTE_SNAPSHOT_MISMATCH';
      booking.props.state = mismatch ? 'MANUAL_REVIEW' : 'CANCELLED';
      if (mismatch) saga.markNeedsAttention();
      else saga.markCompensated();
    }
    return [];
  }

  async startConfirmedCancellation(
    tx: TransactionContext,
    booking: BookingAggregate,
    saga: BookingSagaAggregate,
    cancellationId: string,
    cause: string,
  ): Promise<void> {
    if (saga.props.state !== 'COMPLETED' || booking.props.reservation_version === null) {
      throw new DomainError(
        409,
        'INVALID_STATE',
        'The confirmed reservation is not ready for cancellation.',
      );
    }
    booking.startCompensation(confirmedCancellationReason);
    saga.startCompensating();
    const command = await this.outbox.enqueue(
      tx,
      'CancelConfirmedReservation',
      'cancel-confirmed:' + cancellationId,
      {
        bookingId: booking.props.id,
        roomId: booking.props.room_id,
        reservationId: booking.props.reservation_id,
        cancellationId,
        expectedVersion: booking.props.reservation_version,
      },
      { correlationId: saga.props.id, causationId: cause },
    );
    await this.sagas.appendStep(tx, saga.props.id, 'CancelConfirmedReservation.v1', command, {
      cancellationId,
    });
    await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
  }

  async handleConfirmedCancellationEvent(
    tx: TransactionContext,
    booking: BookingAggregate,
    saga: BookingSagaAggregate,
    message: Message,
  ): Promise<string[]> {
    switch (message.type) {
      case 'ConfirmedReservationCancelled.v1':
      case 'ConfirmedReservationCancellationRejected.v1': {
        const cancellation = await this.cancellations.findLatest(booking.props.id, tx);
        if (
          booking.props.state !== 'CANCELLING' ||
          saga.props.state !== 'COMPENSATING' ||
          cancellation?.status !== 'APPROVED' ||
          message.payload.cancellationId !== cancellation.id ||
          message.payload.roomId !== booking.props.room_id
        ) {
          return [];
        }
        if (message.type === 'ConfirmedReservationCancellationRejected.v1') {
          booking.props.state = 'MANUAL_REVIEW';
          saga.markNeedsAttention();
          await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
          return [];
        }
        if (message.payload.version !== (booking.props.reservation_version ?? 0) + 1) {
          throw new Error('Reservation cancellation version mismatch');
        }
        booking.props.state = 'CANCELLED';
        booking.props.reservation_version = message.payload.version;
        if (cancellation.refund_percent === 0) {
          saga.markCompensated();
          await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
          return [];
        }
        if (!booking.props.receipt_id) throw new Error('Confirmed cancellation receipt missing');
        const key = confirmedCancelRefundKey(cancellation.id);
        const command = await this.outbox.enqueue(
          tx,
          'RefundCancelledBooking',
          'refund:' + key,
          {
            bookingId: booking.props.id,
            receiptId: booking.props.receipt_id,
            cancellationId: cancellation.id,
            compensationKey: key,
            refundPercent: cancellation.refund_percent,
            amount: cancellation.refund_amount,
            currency: 'VND',
            reservationClosedProof: {
              source: 'inventory',
              closure: 'RELEASED',
              reservationId: booking.props.reservation_id,
              bookingId: booking.props.id,
              version: message.payload.version,
              observedAt: message.payload.observedAt,
              resultMessageId: message.messageId,
            },
          },
          { correlationId: saga.props.id, causationId: message.messageId },
        );
        await this.cancellations.markRefundPending(tx, cancellation.id);
        await this.sagas.appendStep(tx, saga.props.id, 'RefundCancelledBooking.v1', command, {
          cancellationId: cancellation.id,
        });
        saga.markWaitRefund();
        await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
        return [command];
      }
      case 'RefundPending.v1':
      case 'RefundSucceeded.v1':
      case 'RefundRequiresAttention.v1': {
        const cancellation = await this.cancellations.findLatest(booking.props.id, tx);
        if (
          booking.props.state !== 'CANCELLED' ||
          !cancellation?.refund_state ||
          cancellation.refund_state === 'SUCCEEDED' ||
          message.payload.compensationKey !== confirmedCancelRefundKey(cancellation.id) ||
          message.payload.receiptId !== booking.props.receipt_id ||
          (cancellation.refund_id && message.payload.refundId !== cancellation.refund_id)
        ) {
          return [];
        }
        let state: 'PENDING' | 'SUCCEEDED' | 'REQUIRES_ATTENTION' = cancellation.refund_state;
        if (message.type === 'RefundSucceeded.v1') {
          if (message.payload.amount !== cancellation.refund_amount) {
            throw new Error('Refund amount mismatch');
          }
          state = 'SUCCEEDED';
          saga.markCompensated();
        } else if (message.type === 'RefundRequiresAttention.v1') {
          state = 'REQUIRES_ATTENTION';
          saga.markNeedsAttention();
        }
        await this.cancellations.updateRefundOutcome(
          tx,
          cancellation.id,
          state,
          message.payload.refundId,
        );
        await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
        return [];
      }
      default:
        return [];
    }
  }
}

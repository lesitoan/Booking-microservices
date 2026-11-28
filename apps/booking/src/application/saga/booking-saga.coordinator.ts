import type { Message } from '../../contracts/events/messages';
import { BookingAggregate } from '../../domain/booking';
import { BookingSagaAggregate, confirmedCancellationReason } from '../../domain/booking-saga';
import type { BookingRepositoryPort } from '../ports/booking-repository.port';
import type { CommandOutboxPort } from '../ports/command-outbox.port';
import type { RecoveryRepositoryPort } from '../ports/recovery-repository.port';
import type { SagaRepositoryPort } from '../ports/saga-repository.port';
import type { TransactionContext, UnitOfWorkPort } from '../ports/unit-of-work.port';
import type { BookingCompensationService } from './booking-compensation.service';

export class BookingSagaCoordinator {
  constructor(
    private readonly bookings: BookingRepositoryPort,
    private readonly sagas: SagaRepositoryPort,
    private readonly recoveries: RecoveryRepositoryPort,
    private readonly outbox: CommandOutboxPort,
    private readonly compensation: BookingCompensationService,
    private readonly uow: UnitOfWorkPort,
  ) {}

  async handle(tx: TransactionContext, message: Message): Promise<string[]> {
    const id = message.payload.bookingId;
    if (!id) return [];
    const booking = new BookingAggregate(await this.bookings.findById(id, tx, true));
    const saga = new BookingSagaAggregate(await this.sagas.findByBookingIdForUpdate(tx, id));
    const data = message.payload;
    if (
      saga.props.id !== message.correlationId ||
      ('reservationId' in data && data.reservationId !== booking.props.reservation_id) ||
      ('attemptId' in data && data.attemptId !== booking.props.attempt_id)
    ) {
      throw new Error('Saga identity mismatch');
    }
    await this.sagas.appendStep(tx, saga.props.id, message.type, message.messageId, {
      operationKey: message.operationKey,
    });
    if (
      booking.props.reason_code === confirmedCancellationReason &&
      message.type !== 'ReceiptReviewOpened.v1'
    ) {
      return this.compensation.handleConfirmedCancellationEvent(tx, booking, saga, message);
    }

    let pending: string[] = [];
    switch (message.type) {
      case 'RoomHeld.v1': {
        if (saga.props.state !== 'WAIT_HOLD') return [];
        const payload = message.payload;
        const expiresAt = new Date(payload.expiresAt);
        const matchesSnapshot = booking.matchesHeldRoom(payload);
        if (!matchesSnapshot || expiresAt <= (await this.uow.now(tx))) {
          pending = await this.compensation.compensate(
            tx,
            booking,
            saga,
            matchesSnapshot ? 'HOLD_EXPIRED' : 'QUOTE_SNAPSHOT_MISMATCH',
            message.messageId,
          );
          break;
        }
        booking.markRoomHeld(expiresAt, payload.reservationVersion);
        saga.markWaitCustomerPayment(expiresAt);
        break;
      }
      case 'RoomHoldRejected.v1':
        if (saga.props.state !== 'WAIT_HOLD') return [];
        booking.markHoldRejected(message.payload.reason);
        saga.markFailed();
        break;
      case 'PaymentReady.v1':
        if (saga.props.state !== 'WAIT_PAYMENT') return [];
        break;
      case 'PaymentDeclined.v1':
      case 'PaymentPreparationRejected.v1':
        if (saga.props.state !== 'WAIT_PAYMENT') return [];
        pending = await this.compensation.compensate(
          tx,
          booking,
          saga,
          message.type === 'PaymentDeclined.v1' ? 'PAYMENT_DECLINED' : message.payload.reason,
          message.messageId,
        );
        break;
      case 'PaymentSucceeded.v1': {
        const receipt = message.payload;
        if (
          booking.recordPaymentAllocation(
            receipt.receiptId,
            receipt.allocationId,
            receipt.amount,
          ) === 'DUPLICATE'
        ) {
          return [];
        }
        if (saga.props.state !== 'WAIT_PAYMENT') {
          if (booking.props.state !== 'CONFIRMED' && saga.props.state !== 'WAIT_CONFIRM') {
            await this.recoveries.stageRecovery(
              tx,
              booking.props.id,
              receipt.receiptId,
              receipt.amount,
            );
            if (!booking.props.reservation_proof && saga.props.state !== 'COMPENSATING') {
              pending = await this.compensation.compensate(
                tx,
                booking,
                saga,
                'LATE_PAYMENT',
                message.messageId,
              );
            } else {
              pending = await this.compensation.completeClosure(tx, booking, saga);
            }
          }
          break;
        }
        booking.markConfirming();
        saga.markWaitConfirm(booking.props.hold_expires_at);
        const command = await this.outbox.enqueue(
          tx,
          'ConfirmReservation',
          'confirm:' + booking.props.reservation_id,
          {
            bookingId: booking.props.id,
            reservationId: booking.props.reservation_id,
            roomId: booking.props.room_id,
            attemptId: booking.props.attempt_id,
            receiptId: receipt.receiptId,
            amount: receipt.amount,
            currency: 'VND',
          },
          {
            correlationId: saga.props.id,
            causationId: message.messageId,
            deadline: booking.props.hold_expires_at!.toISOString(),
          },
        );
        await this.sagas.appendStep(tx, saga.props.id, 'ConfirmReservation.v1', command);
        pending = [command];
        break;
      }
      case 'ReservationConfirmed.v1': {
        const { confirmedAt, reservationVersion } = message.payload;
        if (!booking.canConfirmWithVersion(reservationVersion)) return [];
        booking.confirm(new Date(confirmedAt), reservationVersion);
        saga.markCompleted();
        break;
      }
      case 'ReservationConfirmationRejected.v1':
        if (saga.props.state !== 'WAIT_CONFIRM') return [];
        pending = await this.compensation.compensate(
          tx,
          booking,
          saga,
          'CONFIRM_REJECTED',
          message.messageId,
        );
        break;
      case 'ReceiptRequiresRefund.v1':
        if (booking.props.state === 'CONFIRMED') return [];
        await this.recoveries.stageRecovery(
          tx,
          booking.props.id,
          message.payload.receiptId,
          message.payload.amount,
        );
        if (
          !booking.props.reservation_proof &&
          ['FAILED', 'COMPENSATED', 'NEEDS_ATTENTION'].includes(saga.props.state)
        ) {
          pending = await this.compensation.compensate(
            tx,
            booking,
            saga,
            'LATE_PAYMENT',
            message.messageId,
          );
        } else {
          pending = await this.compensation.completeClosure(tx, booking, saga);
        }
        break;
      case 'RefundPending.v1':
      case 'RefundSucceeded.v1':
      case 'RefundRequiresAttention.v1': {
        if (booking.props.state === 'CONFIRMED') break;
        const summary = await this.recoveries.applyRefundOutcome(tx, {
          bookingId: booking.props.id,
          receiptId: message.payload.receiptId,
          compensationKey: message.payload.compensationKey,
          refundId: message.payload.refundId,
          messageType: message.type,
          amount: 'amount' in message.payload ? message.payload.amount : undefined,
          terminal: 'terminal' in message.payload ? message.payload.terminal : undefined,
        });
        if (!summary.matched) break;
        if (summary.review) {
          booking.props.state = 'MANUAL_REVIEW';
          if (saga.props.state === 'WAIT_REFUND') saga.markNeedsAttention();
        } else if (summary.pending) {
          booking.props.state = 'REFUND_PENDING';
        } else {
          booking.props.state = 'CANCELLED';
          if (saga.props.state === 'WAIT_REFUND' || saga.props.state === 'NEEDS_ATTENTION') {
            saga.markCompensated();
          }
        }
        break;
      }
      case 'ReceiptReviewOpened.v1':
        booking.addFinancialIssue({
          reviewId: message.payload.reviewId,
          reason: message.payload.reason,
        });
        break;
      case 'ReservationExpired.v1':
        if (
          !['WAIT_HOLD', 'WAIT_CUSTOMER_PAYMENT', 'WAIT_PAYMENT'].includes(saga.props.state) ||
          (booking.props.reservation_version ?? 0) > message.payload.version
        ) {
          return [];
        }
        pending = await this.compensation.compensate(
          tx,
          booking,
          saga,
          'HOLD_EXPIRED',
          message.messageId,
        );
        break;
      case 'ReservationClosed.v1': {
        const { closure, version, observedAt } = message.payload;
        const accepted = booking.recordReservationClosed({
          source: 'inventory',
          reservationId: booking.props.reservation_id,
          bookingId: booking.props.id,
          closure,
          version,
          observedAt,
          resultMessageId: message.messageId,
        });
        if (!accepted) return [];
        pending = await this.compensation.completeClosure(tx, booking, saga);
        break;
      }
      case 'PaymentAttemptClosed.v1':
        booking.recordPaymentInstructionsClosed(
          message.payload.allocationId,
          message.payload.receiptId,
        );
        pending = await this.compensation.completeClosure(tx, booking, saga);
        break;
      case 'ReservationReleaseRejected.v1':
        if (booking.props.state === 'CONFIRMED') return [];
        if (booking.props.allocation_id && booking.props.receipt_id) {
          booking.markConfirming();
          saga.markWaitConfirm(await this.uow.now(tx));
        } else {
          booking.props.state = 'MANUAL_REVIEW';
          saga.markNeedsAttention();
          booking.props.reason_code = message.payload.reason;
        }
        break;
      default:
        return [];
    }

    await this.bookings.saveBookingAndSaga(tx, booking.props, saga.props);
    return pending;
  }
}

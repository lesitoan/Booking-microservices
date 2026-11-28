import type { BookingState, SagaState } from './booking';
import { DomainError } from './errors';

export const confirmedCancellationReason = 'CONFIRMED_BOOKING_CANCELLED';
export const confirmedCancelRefundKey = (cancellationId: string) =>
  'confirmed-cancel:' + cancellationId;

export type SagaProps = {
  id: string;
  state: SagaState;
  step_deadline: Date | null;
  version: number;
};

const activeWatchdogStates: readonly SagaState[] = [
  'WAIT_HOLD',
  'WAIT_CUSTOMER_PAYMENT',
  'WAIT_PAYMENT',
];

const recoverableByState: Partial<Record<SagaState, readonly string[]>> = {
  WAIT_HOLD: ['HoldRoom.v1'],
  WAIT_PAYMENT: ['PreparePayment.v1'],
  COMPENSATING: ['ReleaseReservation.v1', 'ClosePaymentAttempt.v1'],
  WAIT_REFUND: ['RefundReceipt.v1'],
  NEEDS_ATTENTION: ['RefundReceipt.v1'],
};

export class BookingSagaAggregate {
  constructor(readonly props: SagaProps) {}

  assertExpectedVersion(expectedVersion: number): void {
    if (this.props.version !== expectedVersion) {
      throw new DomainError(409, 'VERSION_CONFLICT', 'Saga version has changed.');
    }
  }

  markWaitCustomerPayment(expiresAt: Date): void {
    this.props.state = 'WAIT_CUSTOMER_PAYMENT';
    this.props.step_deadline = expiresAt;
  }

  markWaitPayment(): void {
    this.props.state = 'WAIT_PAYMENT';
  }

  markWaitConfirm(deadline: Date | null): void {
    this.props.state = 'WAIT_CONFIRM';
    this.props.step_deadline = deadline;
  }

  markCompleted(): void {
    this.props.state = 'COMPLETED';
    this.props.step_deadline = null;
  }

  markFailed(): void {
    this.props.state = 'FAILED';
    this.props.step_deadline = null;
  }

  startCompensating(): void {
    this.props.state = 'COMPENSATING';
    this.props.step_deadline = null;
  }

  markWaitRefund(): void {
    this.props.state = 'WAIT_REFUND';
  }

  markCompensated(): void {
    this.props.state = 'COMPENSATED';
  }

  markNeedsAttention(): void {
    this.props.state = 'NEEDS_ATTENTION';
  }

  canExpireOnWatchdog(now: Date): boolean {
    return (
      activeWatchdogStates.includes(this.props.state) &&
      Boolean(this.props.step_deadline) &&
      this.props.step_deadline! <= now
    );
  }

  watchdogTimeoutReason(): 'HOLD_RESULT_TIMEOUT' | 'HOLD_EXPIRED' {
    return this.props.state === 'WAIT_HOLD' ? 'HOLD_RESULT_TIMEOUT' : 'HOLD_EXPIRED';
  }

  confirmedCancellationReplayKind(bookingState: BookingState): string | undefined {
    if (this.props.state === 'COMPENSATING') return 'CancelConfirmedReservation.v1';
    if (
      this.props.state === 'WAIT_REFUND' ||
      (this.props.state === 'NEEDS_ATTENTION' && bookingState === 'CANCELLED')
    ) {
      return 'RefundCancelledBooking.v1';
    }
    return undefined;
  }

  standardReplayKinds(): readonly string[] {
    return recoverableByState[this.props.state] ?? [];
  }
}

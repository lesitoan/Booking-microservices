import { DomainError } from './errors';
import { cancellationRefundAmount, customerRefundPercent, scheduledStay } from './stay';

export type BookingState =
  | 'PENDING_HOLD'
  | 'AWAITING_PAYMENT'
  | 'PAYMENT_PROCESSING'
  | 'CONFIRMING'
  | 'CONFIRMED'
  | 'CANCELLING'
  | 'CANCELLED'
  | 'FAILED'
  | 'REFUND_PENDING'
  | 'MANUAL_REVIEW';

export type SagaState =
  | 'WAIT_HOLD'
  | 'WAIT_CUSTOMER_PAYMENT'
  | 'WAIT_PAYMENT'
  | 'WAIT_CONFIRM'
  | 'COMPENSATING'
  | 'WAIT_REFUND'
  | 'COMPLETED'
  | 'COMPENSATED'
  | 'FAILED'
  | 'NEEDS_ATTENTION';

export type QuoteSnapshot = {
  quoteId: string;
  roomId: string;
  roomCode?: string;
  ownerId: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  nights: number;
  nightlyPrices: { date: string; amount: string }[];
  totalAmount: string;
  currency: 'VND';
  expiresAt: string;
  availabilityGuaranteed: false;
};

export type ReservationClosedProof = {
  source: 'inventory';
  reservationId: string;
  bookingId: string;
  closure: 'RELEASED' | 'EXPIRED' | 'CLOSED_BEFORE_HOLD' | 'ALREADY_CLOSED';
  version: number;
  observedAt: string;
  resultMessageId: string;
};

export type FinancialIssue = { reviewId: string; reason: string };

export type BookingProps = {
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
  financial_issues: FinancialIssue[];
  reservation_proof: ReservationClosedProof | null;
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

export type RoomHeldVerificationInput = {
  ownerId: string;
  quoteId: string;
  roomId: string;
  stay: { checkIn: string; checkOut: string };
  guestCount: number;
  snapshot: {
    nights: number;
    totalAmount: string;
    currency: 'VND';
    nightlyPrices: { date: string; amount: string }[];
  };
  expiresAt: string;
  reservationVersion: number;
};

export function allowedActions(state: BookingState, hasAttempt: boolean): string[] {
  switch (state) {
    case 'PENDING_HOLD':
      return ['VIEW', 'CANCEL'];
    case 'AWAITING_PAYMENT':
      return ['VIEW', 'PAY', 'CANCEL'];
    case 'PAYMENT_PROCESSING':
    case 'CONFIRMING':
      return hasAttempt ? ['VIEW', 'VIEW_PAYMENT'] : ['VIEW'];
    case 'FAILED':
    case 'CANCELLED':
      return ['VIEW', 'CREATE_NEW_BOOKING'];
    case 'CONFIRMED':
    case 'REFUND_PENDING':
    case 'MANUAL_REVIEW':
      return hasAttempt ? ['VIEW', 'VIEW_PAYMENT'] : ['VIEW'];
    default:
      return ['VIEW'];
  }
}

function sameNightlyPrices(
  left: { date: string; amount: string }[],
  right: { date: string; amount: string }[],
): boolean {
  if (left.length !== right.length) return false;
  return left.every((entry, idx) => entry.date === right[idx]?.date && entry.amount === right[idx]?.amount);
}

export class BookingAggregate {
  constructor(readonly props: BookingProps) {}

  static validateQuoteForCreation(snapshot: QuoteSnapshot, now: Date) {
    if (Date.parse(snapshot.expiresAt) <= now.getTime()) {
      throw new DomainError(409, 'QUOTE_EXPIRED', 'Quote has expired.');
    }
    return scheduledStay(snapshot.checkIn, snapshot.checkOut);
  }

  assertOwnedBy(ownerId: string): void {
    if (this.props.owner_id !== ownerId) {
      throw new DomainError(404, 'NOT_FOUND', 'Booking not found.');
    }
  }

  matchesHeldRoom(held: RoomHeldVerificationInput): boolean {
    const { ownerId, nights, totalAmount, guestCount, nightlyPrices, currency, checkIn, checkOut } =
      this.props.snapshot;
    return (
      held.ownerId === ownerId &&
      held.quoteId === this.props.quote_id &&
      held.roomId === this.props.room_id &&
      held.stay.checkIn === checkIn &&
      held.stay.checkOut === checkOut &&
      held.guestCount === guestCount &&
      held.snapshot.nights === nights &&
      held.snapshot.totalAmount === totalAmount &&
      held.snapshot.currency === currency &&
      sameNightlyPrices(held.snapshot.nightlyPrices, nightlyPrices)
    );
  }

  markRoomHeld(expiresAt: Date, reservationVersion: number): void {
    this.props.state = 'AWAITING_PAYMENT';
    this.props.hold_expires_at = expiresAt;
    this.props.reservation_version = reservationVersion;
  }

  markHoldRejected(reason: string): void {
    this.props.state = 'FAILED';
    this.props.reason_code = reason;
  }

  beginPaymentProcessing(now: Date): { alreadyProcessing: boolean; holdExpiresIso?: string } {
    if (this.props.state === 'PAYMENT_PROCESSING') {
      return { alreadyProcessing: true };
    }
    if (
      this.props.state !== 'AWAITING_PAYMENT' ||
      !this.props.hold_expires_at ||
      this.props.hold_expires_at <= now
    ) {
      throw new DomainError(409, 'INVALID_STATE', 'The booking is not accepting payment.');
    }
    const holdExpiresIso = this.props.hold_expires_at.toISOString();
    this.props.state = 'PAYMENT_PROCESSING';
    this.props.attempt_requested = true;
    return { alreadyProcessing: false, holdExpiresIso };
  }

  assertCustomerCancellableBeforeConfirm(): void {
    if (this.props.state !== 'PENDING_HOLD' && this.props.state !== 'AWAITING_PAYMENT') {
      throw new DomainError(409, 'INVALID_STATE', 'The booking cannot be cancelled.');
    }
  }

  startCompensation(reason: string): void {
    this.props.state = 'CANCELLING';
    this.props.reason_code = reason;
  }

  recordPaymentAllocation(receiptId: string, allocationId: string, amount: string): 'DUPLICATE' | 'RECORDED' {
    if (this.props.allocation_id === allocationId && this.props.receipt_id === receiptId) {
      return 'DUPLICATE';
    }
    if (amount !== this.props.snapshot.totalAmount) {
      throw new Error('Allocation amount does not match quote');
    }
    this.props.receipt_id = receiptId;
    this.props.allocation_id = allocationId;
    return 'RECORDED';
  }

  markConfirming(): void {
    this.props.state = 'CONFIRMING';
  }

  canConfirmWithVersion(reservationVersion: number): boolean {
    return (
      Boolean(this.props.allocation_id) &&
      Boolean(this.props.receipt_id) &&
      (this.props.reservation_version ?? 0) <= reservationVersion
    );
  }

  confirm(confirmedAt: Date, reservationVersion: number): void {
    this.props.state = 'CONFIRMED';
    this.props.reason_code = null;
    this.props.confirmed_at = confirmedAt;
    this.props.reservation_version = reservationVersion;
  }

  addFinancialIssue(issue: FinancialIssue): void {
    if (!this.props.financial_issues.some((existing) => existing.reviewId === issue.reviewId)) {
      this.props.financial_issues.push(issue);
    }
  }

  recordReservationClosed(proof: ReservationClosedProof): boolean {
    if ((this.props.reservation_version ?? 0) > proof.version || this.props.state === 'CONFIRMED') {
      return false;
    }
    this.props.reservation_version = proof.version;
    this.props.reservation_proof = proof;
    return true;
  }

  recordPaymentInstructionsClosed(allocationId?: string | null, receiptId?: string | null): void {
    this.props.instructions_closed = true;
    this.props.allocation_id ??= allocationId ?? null;
    this.props.receipt_id ??= receiptId ?? null;
  }

  evaluateCustomerConfirmedCancellation(
    now: Date,
    expectedRefundPercent: number,
    hasPendingCancellation: boolean,
  ): { percent: 80 | 100; refundAmount: string } {
    if (this.props.state !== 'CONFIRMED' || this.props.checked_in_at || !this.props.receipt_id) {
      throw new DomainError(409, 'INVALID_STATE', 'This booking does not allow the requested operation.');
    }
    if (hasPendingCancellation) {
      throw new DomainError(409, 'CANCELLATION_PENDING', 'A cancellation request is awaiting a decision.');
    }
    const percent = customerRefundPercent(this.props.scheduled_check_in_at, now);
    if (percent === null) {
      throw new DomainError(409, 'CANCELLATION_WINDOW_CLOSED', 'The cancellation deadline has passed.');
    }
    if (percent !== expectedRefundPercent) {
      throw new DomainError(
        409,
        'CANCELLATION_TERMS_CHANGED',
        'The refund amount changed. Review the current amount before sending the request.',
      );
    }
    return {
      percent,
      refundAmount: cancellationRefundAmount(this.props.snapshot.totalAmount, percent),
    };
  }

  assertAdminConfirmedCancellable(refundPercent: 0 | 80 | 100, hasPendingCancellation: boolean): string {
    if (
      this.props.state !== 'CONFIRMED' ||
      this.props.checked_in_at ||
      (refundPercent > 0 && !this.props.receipt_id)
    ) {
      throw new DomainError(409, 'INVALID_STATE', 'This booking does not allow the requested operation.');
    }
    if (hasPendingCancellation) {
      throw new DomainError(409, 'CANCELLATION_PENDING', 'A cancellation request is awaiting a decision.');
    }
    return cancellationRefundAmount(this.props.snapshot.totalAmount, refundPercent);
  }

  assertCanCheckIn(now: Date, suppliedCode: string | undefined, hasPendingCancellation: boolean): void {
    if (
      this.props.state !== 'CONFIRMED' ||
      this.props.checked_in_at ||
      now < this.props.scheduled_check_in_at ||
      now >= this.props.scheduled_check_out_at
    ) {
      throw new DomainError(409, 'INVALID_STATE', 'This booking does not allow the requested operation.');
    }
    if (hasPendingCancellation) {
      throw new DomainError(409, 'CANCELLATION_PENDING', 'A cancellation request is awaiting a decision.');
    }
    if (!this.props.check_in_code || this.props.check_in_code !== suppliedCode) {
      throw new DomainError(422, 'CHECK_IN_CODE_INVALID', 'The check-in code is incorrect.');
    }
  }

  assertCanCheckOut(): void {
    if (this.props.state !== 'CONFIRMED' || !this.props.checked_in_at || this.props.checked_out_at) {
      throw new DomainError(409, 'INVALID_STATE', 'This booking does not allow the requested operation.');
    }
  }

  projectOverview() {
    const {
      ownerId: _owner,
      availabilityGuaranteed: _availability,
      expiresAt: _expiry,
      ...snapshot
    } = this.props.snapshot;
    return {
      bookingId: this.props.id,
      reservationId: this.props.reservation_id,
      snapshot,
      state: this.props.state,
      reasonCode: this.props.reason_code,
      holdExpiresAt: this.props.hold_expires_at?.toISOString() ?? null,
      attemptId: this.props.attempt_requested ? this.props.attempt_id : null,
      confirmedAt: this.props.confirmed_at?.toISOString() ?? null,
      scheduledCheckInAt: this.props.scheduled_check_in_at.toISOString(),
      scheduledCheckOutAt: this.props.scheduled_check_out_at.toISOString(),
      checkedInAt: this.props.checked_in_at?.toISOString() ?? null,
      checkedOutAt: this.props.checked_out_at?.toISOString() ?? null,
      financialSummary: {
        allocationId: this.props.allocation_id,
        issues: this.props.financial_issues,
        updatedAt: this.props.updated_at,
      },
      allowedActions: allowedActions(this.props.state, this.props.attempt_requested),
      version: this.props.version,
      createdAt: this.props.created_at,
      updatedAt: this.props.updated_at,
    };
  }
}

import { DomainError } from './errors';

export type RefundableReceiptSnapshot = {
  id: string;
  amount: string;
  direction: string;
  disposition: string;
  mapping_state: string;
  api_transaction_id: string | null;
  bank_account_id: string | null;
  booking_id: string | null;
  reservation_id: string | null;
  allocated: boolean;
};

const openRefundStates = ['INTENT_STORED', 'SUBMITTING', 'PENDING', 'UNKNOWN'] as const;

export class RefundPolicy {
  static hasReturnableProviderMapping(receipt: RefundableReceiptSnapshot): boolean {
    return (
      receipt.mapping_state === 'MAPPED' &&
      Boolean(receipt.api_transaction_id) &&
      Boolean(receipt.bank_account_id)
    );
  }

  static resolveExistingRefund(
    existing: { id: string; state: string; compensation_key: string } | undefined,
    compensationKey: string,
    isSagaDriven: boolean,
  ): { reuseId: string } | undefined {
    if (!existing) return undefined;
    if (isSagaDriven && compensationKey === existing.compensation_key) {
      return { reuseId: existing.id };
    }
    if ((openRefundStates as readonly string[]).includes(existing.state)) {
      throw new DomainError(
        409,
        'REFUND_IN_PROGRESS',
        'An active refund already holds the receipt amount.',
      );
    }
    throw new DomainError(409, 'REFUND_REQUIRES_REVIEW', 'A terminal refund already exists.');
  }

  static assertAdminRefundable(receipt: RefundableReceiptSnapshot): void {
    if (
      receipt.direction !== 'in' ||
      receipt.allocated ||
      !['EXTRA_PAYMENT', 'AMOUNT_MISMATCH', 'UNMATCHED'].includes(receipt.disposition)
    ) {
      throw new DomainError(
        409,
        'RECEIPT_NOT_REFUNDABLE',
        'The receipt requires another recovery path.',
      );
    }
    if (!RefundPolicy.hasReturnableProviderMapping(receipt)) {
      throw new DomainError(
        409,
        'RECEIPT_MAPPING_REQUIRED',
        'The provider transaction has not been matched.',
      );
    }
  }

  static assertCompensationRefundable(
    receipt: RefundableReceiptSnapshot,
    command: {
      bookingId: string;
      amount: string;
      reservationClosedProof: { bookingId: string; reservationId: string };
    },
  ): void {
    if (
      receipt.direction !== 'in' ||
      receipt.booking_id !== command.bookingId ||
      command.reservationClosedProof.bookingId !== command.bookingId ||
      receipt.reservation_id !== command.reservationClosedProof.reservationId ||
      receipt.amount !== command.amount ||
      (!receipt.allocated && receipt.disposition !== 'LATE_PAYMENT')
    ) {
      throw new Error('Refund proof does not match a refundable receipt');
    }
  }

  static evaluateCancelledBookingRefund(
    receipt: RefundableReceiptSnapshot,
    command: {
      bookingId: string;
      cancellationId: string;
      compensationKey: string;
      refundPercent: number;
      amount: string;
      reservationClosedProof: { bookingId: string; reservationId: string };
    },
  ): { requiresReconciliation: boolean } {
    const expected = (BigInt(receipt.amount) * BigInt(command.refundPercent) + 50n) / 100n;
    if (
      receipt.direction !== 'in' ||
      !receipt.allocated ||
      receipt.booking_id !== command.bookingId ||
      command.reservationClosedProof.bookingId !== command.bookingId ||
      receipt.reservation_id !== command.reservationClosedProof.reservationId ||
      command.compensationKey !== 'confirmed-cancel:' + command.cancellationId ||
      BigInt(command.amount) !== expected ||
      expected <= 0n ||
      expected > BigInt(receipt.amount)
    ) {
      throw new Error('Cancellation refund does not match the settled booking receipt');
    }
    return { requiresReconciliation: !RefundPolicy.hasReturnableProviderMapping(receipt) };
  }

  static assertRetryable(state: string): void {
    if (!['UNKNOWN', 'PENDING'].includes(state)) {
      throw new DomainError(
        409,
        'REFUND_REQUIRES_REVIEW',
        'Only pending or unknown refunds are eligible for retry.',
      );
    }
  }
}

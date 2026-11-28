export type PaymentMode = 'disabled' | 'test' | 'sandbox';

export type Transfer = {
  namespace: 'WEBHOOK' | 'API';
  providerId: string;
  bank: string;
  account: string;
  code: string | null;
  direction: 'in' | 'out';
  amount: string;
  reference: string | null;
  bankTransactionAt: string;
  bankAccountId?: string;
};

export type TransferConfiguration = {
  mode: PaymentMode;
  bankCode: string;
  bankName: string;
  account: string;
};

export type PrepareRejectionReason = 'ATTEMPT_CLOSED' | 'DEADLINE_EXPIRED' | 'INVALID_SNAPSHOT';

export function disposition(
  transfer: Transfer,
  config: TransferConfiguration,
  attempt:
    | {
        amount: string;
        allocation: boolean;
        instructionsClosed: boolean;
        deadline: Date;
        state: string;
      }
    | undefined,
  at: Date,
): string {
  if (transfer.direction === 'out') return 'OUTGOING_IGNORED';
  if (
    transfer.bank.toLowerCase() !== config.bankName.toLowerCase() &&
    transfer.bank.toLowerCase() !== config.bankCode.toLowerCase()
  )
    return 'WRONG_BANK';
  if (transfer.account !== config.account) return 'WRONG_ACCOUNT';
  if (!attempt) return 'UNMATCHED';
  if (attempt.allocation) return 'EXTRA_PAYMENT';
  if (transfer.amount !== attempt.amount) return 'AMOUNT_MISMATCH';
  if (
    attempt.instructionsClosed ||
    attempt.deadline <= at ||
    ['CLOSED', 'DECLINED_TEST'].includes(attempt.state)
  )
    return 'LATE_PAYMENT';
  return 'ALLOCATED';
}

export class PaymentAttemptPolicy {
  static evaluatePrepare(input: {
    instructionsClosed: boolean;
    now: Date;
    holdExpiresAtIso: string;
    commandDeadlineIso: string;
    providerMode: PaymentMode;
  }): PrepareRejectionReason | undefined {
    if (input.instructionsClosed) return 'ATTEMPT_CLOSED';
    if (
      input.now.getTime() >=
      Math.min(Date.parse(input.holdExpiresAtIso), Date.parse(input.commandDeadlineIso))
    ) {
      return 'DEADLINE_EXPIRED';
    }
    if (input.providerMode === 'disabled') return 'INVALID_SNAPSHOT';
    return undefined;
  }

  static canDisplayInstructions(input: {
    instructionsClosed: boolean;
    state: string;
    deadline: Date;
    now: Date;
  }): boolean {
    return (
      !input.instructionsClosed &&
      ['AWAITING_TRANSFER', 'REVIEW_REQUIRED'].includes(input.state) &&
      input.deadline.getTime() > input.now.getTime()
    );
  }
}

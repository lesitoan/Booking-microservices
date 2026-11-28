import type { TransactionContext } from './unit-of-work.port';

export const CANCELLATION_REPOSITORY_PORT = Symbol('CANCELLATION_REPOSITORY_PORT');

export type CancellationRecord = {
  id: string;
  requested_at: Date;
  source: 'CUSTOMER' | 'ADMIN';
  reason: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  refund_percent: 0 | 80 | 100;
  refund_amount: string;
  refund_state: 'PENDING' | 'SUCCEEDED' | 'REQUIRES_ATTENTION' | null;
  refund_id: string | null;
  decided_at: Date | null;
  decision_reason: string | null;
};

export interface CancellationRepositoryPort {
  findLatest(bookingId: string, tx?: TransactionContext): Promise<CancellationRecord | undefined>;
  insertCustomerRequest(
    tx: TransactionContext,
    entry: {
      id: string;
      bookingId: string;
      requestedBy: string;
      requestedAt: Date;
      reason: string | null;
      refundPercent: 80 | 100;
      refundAmount: string;
    },
  ): Promise<void>;
  insertAdminApproved(
    tx: TransactionContext,
    entry: {
      id: string;
      bookingId: string;
      actorId: string;
      at: Date;
      reason: string;
      refundPercent: 0 | 80 | 100;
      refundAmount: string;
    },
  ): Promise<void>;
  updateDecision(
    tx: TransactionContext,
    cancellationId: string,
    status: 'APPROVED' | 'REJECTED',
    decidedBy: string,
    decisionReason: string | null,
  ): Promise<void>;
  markRefundPending(tx: TransactionContext, cancellationId: string): Promise<void>;
  updateRefundOutcome(
    tx: TransactionContext,
    cancellationId: string,
    refundState: 'PENDING' | 'SUCCEEDED' | 'REQUIRES_ATTENTION',
    refundId: string,
  ): Promise<void>;
}

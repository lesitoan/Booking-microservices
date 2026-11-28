import type { ReservationClosedProof } from '../../domain/booking';
import type { TransactionContext } from './unit-of-work.port';

export const RECOVERY_REPOSITORY_PORT = Symbol('RECOVERY_REPOSITORY_PORT');

export type PendingRecoveryWork = {
  id: string;
  receipt_id: string;
  amount: string;
  compensation_key: string;
};

export type RecoveryRefundSummary = {
  matched: boolean;
  pending: boolean;
  review: boolean;
};

export type RecoveryRefundView = {
  receiptId: string;
  refundId: string | null;
  amount: string;
  state: string;
  updatedAt: Date;
};

export interface RecoveryRepositoryPort {
  listByBookingId(bookingId: string): Promise<RecoveryRefundView[]>;
  stageRecovery(
    tx: TransactionContext,
    bookingId: string,
    receiptId: string,
    amount: string,
  ): Promise<void>;
  lockWaitCloseRecoveries(
    tx: TransactionContext,
    bookingId: string,
  ): Promise<PendingRecoveryWork[]>;
  markRecoveryRefundDispatched(
    tx: TransactionContext,
    recoveryId: string,
    proof: ReservationClosedProof,
  ): Promise<void>;
  applyRefundOutcome(
    tx: TransactionContext,
    input: {
      bookingId: string;
      receiptId: string;
      compensationKey: string;
      refundId: string;
      messageType: 'RefundPending.v1' | 'RefundSucceeded.v1' | 'RefundRequiresAttention.v1';
      amount?: string;
      terminal?: boolean;
    },
  ): Promise<RecoveryRefundSummary>;
}

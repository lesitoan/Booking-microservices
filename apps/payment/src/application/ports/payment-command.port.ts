import type { Message, MessageType, Payload } from '../../contracts/events/messages';
import type { Transfer, TransferConfiguration } from '../../domain/payment';
import type { RefundableReceiptSnapshot } from '../../domain/refund-policy';
import type { TransactionContext } from './unit-of-work.port';

export const PAYMENT_COMMAND_REPOSITORY_PORT = Symbol('PAYMENT_COMMAND_REPOSITORY_PORT');
export const PAYMENT_OUTBOX_PORT = Symbol('PAYMENT_OUTBOX_PORT');
export const PAYMENT_WEBHOOK_DECODER_PORT = Symbol('PAYMENT_WEBHOOK_DECODER_PORT');

export type WebhookDecoderPort = (rawBody: unknown) => Transfer;

export type LockedAttemptIntent = {
  id: string;
  booking_id: string;
  saga_id: string;
  instructions_closed: boolean;
};

export type AttemptSummary = {
  id: string;
  state: string;
  allocation_id: string | null;
  receipt_id: string | null;
};

export interface PaymentOutboxPort {
  replyResult<T extends MessageType>(
    tx: TransactionContext,
    source: Message,
    type: T,
    payload: Payload<T>,
  ): Promise<string>;
}

export interface PaymentCommandRepositoryPort {
  lockAttemptIntent(
    tx: TransactionContext,
    attemptId: string,
    bookingId: string,
    sagaId: string,
  ): Promise<LockedAttemptIntent>;
  createAwaitingAttempt(
    tx: TransactionContext,
    record: {
      attemptId: string;
      ownerId: string;
      reservationId: string;
      amount: string;
      holdExpiresAt: Date;
    },
  ): Promise<void>;
  markAttemptInstructionsClosed(
    tx: TransactionContext,
    attemptId: string,
  ): Promise<AttemptSummary | undefined>;
  lockRefundableReceipt(
    tx: TransactionContext,
    receiptId: string,
  ): Promise<RefundableReceiptSnapshot>;
  findExistingRefundForReceipt(
    tx: TransactionContext,
    receiptId: string,
  ): Promise<{ id: string; state: string; compensation_key: string } | undefined>;
  insertRefundIntent(
    tx: TransactionContext,
    record: {
      id: string;
      receiptId: string;
      bookingId: string | null;
      sagaId: string | null;
      compensationKey: string;
      amount: string;
    },
  ): Promise<void>;
  lockRefundState(tx: TransactionContext, refundId: string): Promise<string | undefined>;
  scheduleImmediateRefundRetry(tx: TransactionContext, refundId: string): Promise<void>;
  scheduleReconciliation(
    tx: TransactionContext,
    options: { attemptId?: string; receiptId?: string; customerId?: string },
  ): Promise<{ jobId: string; state: string }>;
  receiveTransfer(
    tx: TransactionContext,
    transfer: Transfer,
    config: TransferConfiguration,
    correlationId: string,
  ): Promise<boolean>;
  recordAudit(
    tx: TransactionContext,
    entry: { actorId: string; operation: string; resourceId: string; reason: string },
  ): Promise<void>;
}

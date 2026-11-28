import { Injectable } from '@nestjs/common';
import type {
  AttemptSummary,
  LockedAttemptIntent,
  PaymentCommandRepositoryPort,
} from '../../../application/ports/payment-command.port';
import type { TransactionContext } from '../../../application/ports/unit-of-work.port';
import type { Transfer, TransferConfiguration } from '../../../domain/payment';
import type { RefundableReceiptSnapshot } from '../../../domain/refund-policy';
import { lockIntent, readAttempt } from '../../../modules/attempts/attempts.repository';
import { paymentSession } from '../../../modules/database/payment-session';
import { receive } from '../../../modules/receipts/receipts.repository';
import { schedule } from '../../../modules/reconciliation/reconciliation.worker';
import { refundReceipt } from '../../../modules/refunds/refunds.worker';
import { unwrapSqlSession } from './session-context';

@Injectable()
export class PgPaymentCommandRepositoryAdapter implements PaymentCommandRepositoryPort {
  lockAttemptIntent(
    tx: TransactionContext,
    attemptId: string,
    bookingId: string,
    sagaId: string,
  ): Promise<LockedAttemptIntent> {
    return lockIntent(unwrapSqlSession(tx), attemptId, bookingId, sagaId);
  }

  async createAwaitingAttempt(
    tx: TransactionContext,
    record: {
      attemptId: string;
      ownerId: string;
      reservationId: string;
      amount: string;
      holdExpiresAt: Date;
    },
  ): Promise<void> {
    const db = unwrapSqlSession(tx);
    const {
      rows: [{ code }],
    } = await db.query<{ code: string }>(
      "SELECT 'BK'||lpad(nextval('payment_code_seq')::text,8,'0') AS code",
    );
    await paymentSession(db).paymentAttempt.create({
      data: {
        id: record.attemptId,
        ownerId: record.ownerId,
        reservationId: record.reservationId,
        amount: BigInt(record.amount),
        code,
        state: 'AWAITING_TRANSFER',
        deadline: record.holdExpiresAt,
      },
    });
  }

  async markAttemptInstructionsClosed(
    tx: TransactionContext,
    attemptId: string,
  ): Promise<AttemptSummary | undefined> {
    const db = unwrapSqlSession(tx);
    await db.query(
      'UPDATE payment_attempt_intents SET instructions_closed=true,updated_at=clock_timestamp() WHERE id=$1',
      [attemptId],
    );
    await db.query(
      "UPDATE payment_attempts SET state=CASE WHEN state IN ('RECEIVED','DECLINED_TEST') THEN state ELSE 'CLOSED' END,updated_at=clock_timestamp() WHERE id=$1",
      [attemptId],
    );
    return readAttempt(db, 'a.id', attemptId);
  }

  lockRefundableReceipt(
    tx: TransactionContext,
    receiptId: string,
  ): Promise<RefundableReceiptSnapshot> {
    return refundReceipt(unwrapSqlSession(tx), receiptId, true);
  }

  async findExistingRefundForReceipt(
    tx: TransactionContext,
    receiptId: string,
  ): Promise<{ id: string; state: string; compensation_key: string } | undefined> {
    const {
      rows: [existing],
    } = await unwrapSqlSession(tx).query<{ id: string; state: string; compensation_key: string }>(
      'SELECT id,state,compensation_key FROM payment_refunds WHERE receipt_id=$1',
      [receiptId],
    );
    return existing;
  }

  async insertRefundIntent(
    tx: TransactionContext,
    record: {
      id: string;
      receiptId: string;
      bookingId: string | null;
      sagaId: string | null;
      compensationKey: string;
      amount: string;
    },
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      "INSERT INTO payment_refunds(id,receipt_id,booking_id,saga_id,compensation_key,provider_key,amount,state) VALUES ($1,$2,$3,$4,$5,$6,$7,'INTENT_STORED')",
      [
        record.id,
        record.receiptId,
        record.bookingId,
        record.sagaId,
        record.compensationKey,
        'refund-' + record.receiptId,
        record.amount,
      ],
    );
  }

  async lockRefundState(tx: TransactionContext, refundId: string): Promise<string | undefined> {
    const {
      rows: [refund],
    } = await unwrapSqlSession(tx).query<{ state: string }>(
      'SELECT state FROM payment_refunds WHERE id=$1 FOR UPDATE',
      [refundId],
    );
    return refund?.state;
  }

  async scheduleImmediateRefundRetry(tx: TransactionContext, refundId: string): Promise<void> {
    await unwrapSqlSession(tx).query(
      'UPDATE payment_refunds SET next_run=clock_timestamp() WHERE id=$1',
      [refundId],
    );
  }

  scheduleReconciliation(
    tx: TransactionContext,
    options: { attemptId?: string; receiptId?: string; customerId?: string },
  ): Promise<{ jobId: string; state: string }> {
    return schedule(unwrapSqlSession(tx), options);
  }

  receiveTransfer(
    tx: TransactionContext,
    transfer: Transfer,
    config: TransferConfiguration,
    correlationId: string,
  ): Promise<boolean> {
    return receive(unwrapSqlSession(tx), transfer, config, correlationId);
  }

  async recordAudit(
    tx: TransactionContext,
    entry: { actorId: string; operation: string; resourceId: string; reason: string },
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      "INSERT INTO payment_audit(actor_id,operation,resource_id,reason,result) VALUES ($1,$2,$3,$4,'ACCEPTED')",
      [entry.actorId, entry.operation, entry.resourceId, entry.reason],
    );
  }
}

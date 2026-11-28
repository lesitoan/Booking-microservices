import { Inject, Injectable } from '@nestjs/common';
import type {
  CancellationRecord,
  CancellationRepositoryPort,
} from '../../../application/ports/cancellation-repository.port';
import type { TransactionContext } from '../../../application/ports/unit-of-work.port';
import { DATABASE, type Database } from '../../../platform/database';
import { sessionOrPool, unwrapSqlSession } from './session-context';

@Injectable()
export class SqlCancellationRepositoryAdapter implements CancellationRepositoryPort {
  constructor(@Inject(DATABASE) private readonly pool: Database) {}

  async findLatest(
    bookingId: string,
    tx?: TransactionContext,
  ): Promise<CancellationRecord | undefined> {
    const { rows } = await sessionOrPool(this.pool, tx).query<CancellationRecord>(
      "SELECT id,requested_at,source,reason,status,refund_percent,refund_amount::text,refund_state,refund_id,decided_at,decision_reason FROM booking_cancellations WHERE booking_id=$1 ORDER BY (status <> 'REJECTED') DESC, requested_at DESC, id LIMIT 1",
      [bookingId],
    );
    return rows[0];
  }

  async insertCustomerRequest(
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
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      "INSERT INTO booking_cancellations(id,booking_id,requested_by,source,requested_at,reason,status,refund_percent,refund_amount) VALUES ($1,$2,$3,'CUSTOMER',$4,$5,'PENDING',$6,$7)",
      [
        entry.id,
        entry.bookingId,
        entry.requestedBy,
        entry.requestedAt,
        entry.reason,
        entry.refundPercent,
        entry.refundAmount,
      ],
    );
  }

  async insertAdminApproved(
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
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      "INSERT INTO booking_cancellations(id,booking_id,requested_by,source,requested_at,reason,status,refund_percent,refund_amount,decided_by,decided_at,decision_reason) VALUES($1,$2,$3,'ADMIN',$4,$5,'APPROVED',$6,$7,$3,$4,$5)",
      [
        entry.id,
        entry.bookingId,
        entry.actorId,
        entry.at,
        entry.reason,
        entry.refundPercent,
        entry.refundAmount,
      ],
    );
  }

  async updateDecision(
    tx: TransactionContext,
    cancellationId: string,
    status: 'APPROVED' | 'REJECTED',
    decidedBy: string,
    decisionReason: string | null,
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      'UPDATE booking_cancellations SET status=$2,decided_by=$3,decided_at=clock_timestamp(),decision_reason=$4 WHERE id=$1',
      [cancellationId, status, decidedBy, decisionReason],
    );
  }

  async markRefundPending(tx: TransactionContext, cancellationId: string): Promise<void> {
    await unwrapSqlSession(tx).query(
      "UPDATE booking_cancellations SET refund_state='PENDING' WHERE id=$1",
      [cancellationId],
    );
  }

  async updateRefundOutcome(
    tx: TransactionContext,
    cancellationId: string,
    refundState: 'PENDING' | 'SUCCEEDED' | 'REQUIRES_ATTENTION',
    refundId: string,
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      'UPDATE booking_cancellations SET refund_state=$2,refund_id=$3 WHERE id=$1',
      [cancellationId, refundState, refundId],
    );
  }
}

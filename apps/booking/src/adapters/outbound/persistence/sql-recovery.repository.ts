import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  PendingRecoveryWork,
  RecoveryRefundSummary,
  RecoveryRefundView,
  RecoveryRepositoryPort,
} from '../../../application/ports/recovery-repository.port';
import type { TransactionContext } from '../../../application/ports/unit-of-work.port';
import type { ReservationClosedProof } from '../../../domain/booking';
import { BookingRecoveryEntity } from '../../../modules/database/entities';
import { DATABASE, type Database } from '../../../platform/database';
import { ormManager } from '../../../platform/typeorm-database';
import { unwrapSqlSession } from './session-context';

@Injectable()
export class SqlRecoveryRepositoryAdapter implements RecoveryRepositoryPort {
  constructor(@Inject(DATABASE) private readonly pool: Database) {}

  async listByBookingId(bookingId: string): Promise<RecoveryRefundView[]> {
    const recovery = await ormManager(this.pool)
      .getRepository(BookingRecoveryEntity)
      .find({
        where: { booking_id: bookingId },
        order: { updated_at: 'ASC', id: 'ASC' },
      });
    return recovery.map((row) => ({
      receiptId: row.receipt_id,
      refundId: row.refund_id,
      amount: row.amount,
      state: row.state,
      updatedAt: row.updated_at,
    }));
  }

  async stageRecovery(
    tx: TransactionContext,
    bookingId: string,
    receiptId: string,
    amount: string,
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      "INSERT INTO booking_recovery(id,booking_id,receipt_id,compensation_key,amount,state) VALUES ($1,$2,$3,$4,$5,'WAIT_CLOSE') ON CONFLICT(receipt_id) DO NOTHING",
      [randomUUID(), bookingId, receiptId, 'booking-refund:' + receiptId, amount],
    );
  }

  async lockWaitCloseRecoveries(
    tx: TransactionContext,
    bookingId: string,
  ): Promise<PendingRecoveryWork[]> {
    const { rows } = await unwrapSqlSession(tx).query<PendingRecoveryWork>(
      "SELECT id,receipt_id,amount::text,compensation_key FROM booking_recovery WHERE booking_id=$1 AND state='WAIT_CLOSE' ORDER BY id FOR UPDATE",
      [bookingId],
    );
    return rows;
  }

  async markRecoveryRefundDispatched(
    tx: TransactionContext,
    recoveryId: string,
    proof: ReservationClosedProof,
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      "UPDATE booking_recovery SET state='REFUND_PENDING',reservation_proof=$2,updated_at=clock_timestamp() WHERE id=$1",
      [recoveryId, JSON.stringify(proof)],
    );
  }

  async applyRefundOutcome(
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
  ): Promise<RecoveryRefundSummary> {
    const db = unwrapSqlSession(tx);
    const {
      rows: [record],
    } = await db.query<PendingRecoveryWork & { state: string }>(
      'SELECT id,receipt_id,amount::text,compensation_key,state FROM booking_recovery WHERE booking_id=$1 AND receipt_id=$2 AND compensation_key=$3 FOR UPDATE',
      [input.bookingId, input.receiptId, input.compensationKey],
    );
    if (!record || record.state === 'SUCCEEDED' || record.state === 'TERMINAL_REVIEW') {
      return { matched: false, pending: false, review: false };
    }
    if (input.messageType === 'RefundSucceeded.v1' && record.amount !== input.amount) {
      throw new Error('Refund amount mismatch');
    }
    let state = record.state;
    switch (input.messageType) {
      case 'RefundPending.v1':
        break;
      case 'RefundRequiresAttention.v1':
        state = input.terminal ? 'TERMINAL_REVIEW' : 'MANUAL_REVIEW';
        break;
      case 'RefundSucceeded.v1':
        state = 'SUCCEEDED';
        break;
    }
    await db.query(
      'UPDATE booking_recovery SET state=$2,refund_id=$3,updated_at=clock_timestamp() WHERE id=$1',
      [record.id, state, input.refundId],
    );
    const {
      rows: [summary],
    } = await db.query<{ pending: boolean; review: boolean }>(
      "SELECT bool_or(state<>'SUCCEEDED') AS pending,bool_or(state IN ('MANUAL_REVIEW','TERMINAL_REVIEW')) AS review FROM booking_recovery WHERE booking_id=$1",
      [input.bookingId],
    );
    return { matched: true, pending: summary.pending, review: summary.review };
  }
}

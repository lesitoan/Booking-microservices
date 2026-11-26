import { randomUUID } from 'node:crypto';
import type { Database, SqlSession } from '../../platform/database';
import type { Message } from '../../contracts/events/messages';
import { transaction } from '../../platform/db';
import { ApiError } from '../../platform/http';
import { enqueue, result } from '../../platform/messaging';
import { schedule } from '../reconciliation/reconciliation.worker';
import { ProviderFailure, type RefundCall, type SePayApi } from '../providers/sepay-api';

export type Refund = {
  id: string;
  receipt_id: string;
  booking_id: string | null;
  saga_id: string | null;
  compensation_key: string;
  provider_key: string;
  amount: string;
  state: string;
  provider_id: string | null;
  tries: number;
  last_error: string | null;
  created_at: Date;
  updated_at: Date;
  attention_sent: boolean;
};
type Receipt = {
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
type RefundProvider = Pick<SePayApi, 'refund'>;
const openStates = ['INTENT_STORED', 'SUBMITTING', 'PENDING', 'UNKNOWN'];
const terminalStates = ['SUCCEEDED', 'FAILED', 'REJECTED'];

export async function refundReceipt(
  db: Database | SqlSession,
  id: string,
  lock = false,
): Promise<Receipt> {
  const {
    rows: [receipt],
  } = await db.query<Receipt>(
    'SELECT r.id,r.amount::text,r.direction,r.disposition,r.mapping_state,r.api_transaction_id,r.bank_account_id,' +
      'i.booking_id,a.reservation_id,al.id IS NOT NULL AS allocated FROM receipts r ' +
      'LEFT JOIN payment_attempts a ON a.id=r.attempt_id LEFT JOIN payment_attempt_intents i ON i.id=a.id ' +
      'LEFT JOIN receipt_allocations al ON al.receipt_id=r.id WHERE r.id=$1' +
      (lock ? ' FOR UPDATE OF r' : ''),
    [id],
  );
  if (!receipt) throw new ApiError(404, 'NOT_FOUND', 'Receipt not found.');
  return receipt;
}

function returnableMapping(receipt: Receipt): boolean {
  return (
    receipt.mapping_state === 'MAPPED' && !!receipt.api_transaction_id && !!receipt.bank_account_id
  );
}

async function insertRefund(
  db: SqlSession,
  receipt: Receipt,
  compensationKey: string,
  saga?: string,
  amount = receipt.amount,
): Promise<string> {
  const {
    rows: [old],
  } = await db.query<{ id: string; state: string; compensation_key: string }>(
    'SELECT id,state,compensation_key FROM payment_refunds WHERE receipt_id=$1',
    [receipt.id],
  );
  if (old) {
    if (saga && compensationKey === old.compensation_key) return old.id;
    if (openStates.includes(old.state))
      throw new ApiError(
        409,
        'REFUND_IN_PROGRESS',
        'An active refund already holds the receipt amount.',
      );
    throw new ApiError(409, 'REFUND_REQUIRES_REVIEW', 'A terminal refund already exists.');
  }
  const id = randomUUID();
  await db.query(
    "INSERT INTO payment_refunds(id,receipt_id,booking_id,saga_id,compensation_key,provider_key,amount,state) VALUES ($1,$2,$3,$4,$5,$6,$7,'INTENT_STORED')",
    [
      id,
      receipt.id,
      receipt.booking_id,
      saga ?? null,
      compensationKey,
      'refund-' + receipt.id,
      amount,
    ],
  );
  return id;
}

export async function adminRefund(db: SqlSession, id: string): Promise<string> {
  const receipt = await refundReceipt(db, id, true);
  if (
    receipt.direction !== 'in' ||
    receipt.allocated ||
    !['EXTRA_PAYMENT', 'AMOUNT_MISMATCH', 'UNMATCHED'].includes(receipt.disposition)
  ) {
    throw new ApiError(
      409,
      'RECEIPT_NOT_REFUNDABLE',
      'The receipt requires another recovery path.',
    );
  }
  if (!returnableMapping(receipt))
    throw new ApiError(
      409,
      'RECEIPT_MAPPING_REQUIRED',
      'The provider transaction has not been matched.',
    );
  return insertRefund(db, receipt, 'admin-refund:' + id);
}

export async function compensationRefund(
  db: SqlSession,
  message: Message<'RefundReceipt'>,
): Promise<string[]> {
  const payload = message.payload;
  const receipt = await refundReceipt(db, payload.receiptId, true);
  const proof = payload.reservationClosedProof;
  if (
    receipt.direction !== 'in' ||
    receipt.booking_id !== payload.bookingId ||
    proof.bookingId !== payload.bookingId ||
    receipt.reservation_id !== proof.reservationId ||
    receipt.amount !== payload.amount ||
    (!receipt.allocated && receipt.disposition !== 'LATE_PAYMENT')
  )
    throw new Error('Refund proof does not match a refundable receipt');
  const refundId = await insertRefund(db, receipt, payload.compensationKey, message.correlationId);
  return [
    await result(db, message, 'RefundPending', {
      bookingId: payload.bookingId,
      receiptId: receipt.id,
      compensationKey: payload.compensationKey,
      refundId,
      state: 'PENDING',
    }),
  ];
}

export async function retryRefund(db: SqlSession, id: string): Promise<string> {
  const {
    rows: [refund],
  } = await db.query<{ state: string }>(
    'SELECT state FROM payment_refunds WHERE id=$1 FOR UPDATE',
    [id],
  );
  if (!refund) throw new ApiError(404, 'NOT_FOUND', 'Refund not found.');
  if (!['UNKNOWN', 'PENDING'].includes(refund.state)) {
    throw new ApiError(
      409,
      'REFUND_REQUIRES_REVIEW',
      'Only pending or unknown refunds are eligible for retry.',
    );
  }
  await db.query('UPDATE payment_refunds SET next_run=clock_timestamp() WHERE id=$1', [id]);
  return refund.state;
}

export async function cancelledBookingRefund(
  db: SqlSession,
  message: Message<'RefundCancelledBooking'>,
): Promise<string[]> {
  const payload = message.payload;
  const receipt = await refundReceipt(db, payload.receiptId, true);
  const proof = payload.reservationClosedProof;
  const expected = (BigInt(receipt.amount) * BigInt(payload.refundPercent) + 50n) / 100n;
  if (
    receipt.direction !== 'in' || !receipt.allocated ||
    receipt.booking_id !== payload.bookingId || proof.bookingId !== payload.bookingId ||
    receipt.reservation_id !== proof.reservationId ||
    payload.compensationKey !== 'confirmed-cancel:' + payload.cancellationId ||
    BigInt(payload.amount) !== expected || expected <= 0n || expected > BigInt(receipt.amount)
  ) {
    throw new Error('Cancellation refund does not match the settled booking receipt');
  }
  const refundId = await insertRefund(
    db, receipt, payload.compensationKey, message.correlationId, payload.amount,
  );
  if (!returnableMapping(receipt)) await schedule(db, { receiptId: receipt.id });
  return [
    await result(db, message, 'RefundPending', {
      bookingId: payload.bookingId,
      receiptId: receipt.id,
      compensationKey: payload.compensationKey,
      refundId,
      state: 'PENDING',
    }),
  ];
}

export class Refunds {
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;

  constructor(
    private readonly pool: Database,
    private readonly provider: RefundProvider,
  ) {}

  start(): void {
    this.timer = setInterval(() => {
      if (this.running) return;
      this.running = this.tick()
        .catch(() => {
          process.stderr.write(
            JSON.stringify({ level: 'warn', service: 'payment', code: 'REFUND_WORKER_RETRY' }) +
              '\n',
          );
        })
        .finally(() => {
          this.running = undefined;
        });
    }, 750).unref();
  }

  async close(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }

  private async tick(): Promise<void> {
    const lease = randomUUID();
    const { rows } = await this.pool.query<Refund>(
      "WITH next AS (SELECT id FROM payment_refunds WHERE state NOT IN ('SUCCEEDED','FAILED','REJECTED') " +
        'AND next_run<=clock_timestamp() AND (lease_until IS NULL OR lease_until<=clock_timestamp()) ' +
        'ORDER BY next_run,id LIMIT 4 FOR UPDATE SKIP LOCKED) ' +
        "UPDATE payment_refunds r SET state=CASE WHEN r.state='INTENT_STORED' THEN 'SUBMITTING' ELSE r.state END," +
        "lease_id=$1,lease_until=clock_timestamp()+interval '15 seconds',tries=tries+1 FROM next WHERE r.id=next.id RETURNING r.*,r.amount::text AS amount",
      [lease],
    );
    const completed = await Promise.allSettled(rows.map((refund) => this.process(refund, lease)));
    if (completed.some((item) => item.status === 'rejected'))
      throw new Error('Refund cycle incomplete');
  }

  private async process(refund: Refund, lease: string): Promise<void> {
    const receipt = await refundReceipt(this.pool, refund.receipt_id);
    let providerResult: RefundCall | undefined;
    let failure: ProviderFailure | undefined;
    const mapped = returnableMapping(receipt);
    if (mapped) {
      try {
        providerResult = await this.provider.refund({
          transactionId: receipt.api_transaction_id!,
          bankAccountId: receipt.bank_account_id!,
          amount: refund.amount,
          key: refund.provider_key,
          providerId: refund.provider_id ?? undefined,
        });
      } catch (error) {
        failure =
          error instanceof ProviderFailure ? error : new ProviderFailure('PROVIDER_UNKNOWN');
      }
    } else {
      failure = new ProviderFailure('RECEIPT_MAPPING_REQUIRED');
    }
    const state = providerResult?.state ?? (failure?.terminal ? 'REJECTED' : 'UNKNOWN');
    const providerId = providerResult?.providerId ?? refund.provider_id;
    const overdue = Date.now() - refund.created_at.getTime() >= 900000;
    const attention =
      (terminalStates.includes(state) && state !== 'SUCCEEDED') ||
      (overdue && !terminalStates.includes(state));
    // Mapping retries do not consume a provider attempt. Poll promptly after obtaining a new refund ID.
    const delay =
      !mapped || (providerId && !refund.provider_id) || refund.tries <= 1
        ? 5
        : refund.tries === 2
          ? 15
          : 60;
    await transaction(this.pool, async (db) => {
      const updated = await db.query(
        "UPDATE payment_refunds SET state=$3,provider_id=$4,last_error=$5,next_run=clock_timestamp()+$6*interval '1 second'," +
          'lease_id=NULL,lease_until=NULL,attention_sent=attention_sent OR $7,tries=CASE WHEN $8 THEN tries ELSE greatest(0,tries-1) END,' +
          'updated_at=clock_timestamp() WHERE id=$1 AND lease_id=$2',
        [refund.id, lease, state, providerId, failure?.code ?? null, delay, attention, mapped],
      );
      if (!updated.rowCount) return;
      if (state === 'SUCCEEDED')
        await db.query("UPDATE payment_reviews SET state='RESOLVED' WHERE receipt_id=$1", [
          receipt.id,
        ]);
      if (attention)
        await db.query(
          'INSERT INTO payment_reviews(id,receipt_id,reason) VALUES ($1,$2,$3) ON CONFLICT(receipt_id,reason) DO NOTHING',
          [
            randomUUID(),
            receipt.id,
            terminalStates.includes(state) ? 'REFUND_FINAL_FAILURE' : 'REFUND_UNCERTAIN',
          ],
        );
      if (!refund.booking_id || !refund.saga_id) return;
      const context = { correlationId: refund.saga_id };
      const data = {
        bookingId: refund.booking_id,
        receiptId: refund.receipt_id,
        compensationKey: refund.compensation_key,
        refundId: refund.id,
      };
      if (state === 'SUCCEEDED') {
        await enqueue(
          db,
          'RefundSucceeded',
          'refundSucceeded:' + refund.id,
          {
            ...data,
            amount: refund.amount,
            currency: 'VND',
            succeededAt: new Date().toISOString(),
            providerRefundId: providerId!,
          },
          context,
        );
      } else if (attention && (!refund.attention_sent || terminalStates.includes(state))) {
        await enqueue(
          db,
          'RefundRequiresAttention',
          'refundAttention:' + refund.id + ':' + state,
          {
            ...data,
            terminal: terminalStates.includes(state),
            safeReason: failure?.code ?? state,
          },
          context,
        );
      } else if (state === 'PENDING' || state === 'UNKNOWN') {
        if (state !== refund.state)
          await enqueue(
            db,
            'RefundPending',
            'refundPending:' + refund.id + ':' + state,
            { ...data, state },
            context,
          );
      }
    });
  }
}

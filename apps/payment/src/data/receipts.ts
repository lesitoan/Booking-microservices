import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { enqueue } from '../../../../packages/technical/messaging';
import { disposition, type Transfer, type TransferConfiguration } from '../core/payment';
import { readAttempt } from './attempts';

type Alias = { verdict: boolean; receipt_id: string };

export async function receiptAlias(db: PoolClient, transfer: Transfer): Promise<Alias | undefined> {
  const { rows } = await db.query<Alias>('SELECT verdict,receipt_id FROM provider_event_aliases WHERE namespace=$1 AND provider_id=$2',
    [transfer.namespace, transfer.providerId]);
  return rows[0];
}

export async function recordAlias(db: PoolClient, transfer: Transfer, receipt: string, verdict: boolean) {
  await db.query('INSERT INTO provider_event_aliases(namespace,provider_id,receipt_id,verdict) VALUES ($1,$2,$3,$4)',
    [transfer.namespace, transfer.providerId, receipt, verdict]);
}

export async function receive(
  db: PoolClient, transfer: Transfer, config: TransferConfiguration, correlationId?: string,
  options: { forceReview?: boolean } = {},
): Promise<boolean> {
  const lockingKey = [transfer.namespace, transfer.providerId].join(':');
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,84291))', [lockingKey]);
  const prior = await receiptAlias(db, transfer);
  if (prior) return prior.verdict;
  const candidates = transfer.code
    ? await db.query<{ id: string }>('SELECT i.id FROM payment_attempt_intents i JOIN payment_attempts a ON i.id=a.id WHERE a.code=$1 FOR UPDATE OF i', [transfer.code])
    : undefined;
  const linked = candidates?.rows[0] && await readAttempt(db, 'a.id', candidates.rows[0].id);
  const at = (await db.query<{ at: Date }>('SELECT clock_timestamp() AS at')).rows[0].at;
  const status = options.forceReview ? 'ID_MAPPING_REVIEW' : disposition(transfer, config, linked ? {
    ...linked, instructionsClosed: linked.instructions_closed, allocation: linked.allocation_id !== null,
  } : undefined, at);
  const knownAttempt = ['WRONG_BANK','WRONG_ACCOUNT','OUTGOING_IGNORED','UNMATCHED'].includes(status) ? undefined : linked;
  const receiptId = randomUUID();
  const mapped = transfer.namespace === 'API';
  const mapping = options.forceReview ? 'ID_MAPPING_REVIEW' : mapped ? 'MAPPED' : 'WEBHOOK_ONLY';
  await db.query(
    'INSERT INTO receipts(id,amount,direction,bank,account,code,reference,bank_transaction_at,observed_at,attempt_id,disposition,mapping_state,api_transaction_id,bank_account_id)' +
    ' VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)',
    [receiptId, transfer.amount, transfer.direction, transfer.bank, transfer.account, transfer.code, transfer.reference,
      transfer.bankTransactionAt, at, knownAttempt?.id ?? null, status, mapping,
      mapped ? transfer.providerId : null, transfer.bankAccountId ?? null],
  );
  const verdict = status === 'ALLOCATED';
  await recordAlias(db, transfer, receiptId, verdict);
  if (status === 'ALLOCATED' && knownAttempt) {
    const allocationId = randomUUID();
    await db.query('INSERT INTO receipt_allocations(id,attempt_id,receipt_id) VALUES ($1,$2,$3)', [allocationId, knownAttempt.id, receiptId]);
    await db.query("UPDATE payment_attempts SET state='RECEIVED',updated_at=$2 WHERE id=$1", [knownAttempt.id, at]);
    await enqueue(db, 'PaymentSucceeded', 'allocation:' + allocationId, {
      bookingId: knownAttempt.booking_id, attemptId: knownAttempt.id, receiptId,
      bankTransactionAt: transfer.bankTransactionAt, observedAt: at.toISOString(), allocationId, amount: transfer.amount, currency: 'VND',
    }, { correlationId: knownAttempt.saga_id, causationId: correlationId });
  } else if (status === 'LATE_PAYMENT' && knownAttempt) {
    await enqueue(db, 'ReceiptRequiresRefund', 'late:' + receiptId, {
      bookingId: knownAttempt.booking_id, attemptId: knownAttempt.id, receiptId,
      amount: transfer.amount, currency: 'VND', reason: 'LATE_PAYMENT', mappingState: mapping,
    }, { correlationId: knownAttempt.saga_id, causationId: correlationId });
  } else if (status !== 'OUTGOING_IGNORED') {
    const reviewId = randomUUID();
    await db.query('INSERT INTO payment_reviews(id,receipt_id,reason) VALUES ($1,$2,$3)', [reviewId, receiptId, status]);
    if (knownAttempt) {
      if (status === 'AMOUNT_MISMATCH' && !knownAttempt.instructions_closed) {
        await db.query("UPDATE payment_attempts SET state='REVIEW_REQUIRED',updated_at=$2 WHERE id=$1 AND state='AWAITING_TRANSFER'",
          [knownAttempt.id, at]);
      }
      await enqueue(db, 'ReceiptReviewOpened', 'review:' + reviewId, {
        bookingId: knownAttempt.booking_id, attemptId: knownAttempt.id, reviewId, reason: status,
      }, { correlationId: knownAttempt.saga_id, causationId: correlationId });
    }
  }
  return verdict;
}

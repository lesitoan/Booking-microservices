import { paymentSession } from '../database/payment-session';
import { randomUUID } from 'node:crypto';
import type { SqlSession } from '../../platform/database';
import { enqueue } from '../../platform/messaging';
import { disposition, type Transfer, type TransferConfiguration } from '../../domain/payment';
import { readAttempt } from '../attempts/attempts.repository';

type Alias = { verdict: boolean; receipt_id: string };

export async function receiptAlias(db: SqlSession, transfer: Transfer): Promise<Alias | undefined> {
  const alias = await paymentSession(db).providerEventAlias.findUnique({
    where: {
      namespace_providerId: { namespace: transfer.namespace, providerId: transfer.providerId },
    },
  });
  return alias ? { verdict: alias.verdict, receipt_id: alias.receiptId } : undefined;
}

export async function recordAlias(
  db: SqlSession,
  transfer: Transfer,
  receipt: string,
  verdict: boolean,
) {
  await paymentSession(db).providerEventAlias.create({
    data: {
      namespace: transfer.namespace,
      providerId: transfer.providerId,
      receiptId: receipt,
      verdict,
    },
  });
}

type MappingMatch = {
  id: string;
  disposition: string;
  mapping_state: string;
  same_source: boolean;
  other_source: boolean;
};

function bankName(transfer: Transfer, config: TransferConfiguration): string {
  const presented = transfer.bank.toLowerCase();
  return [config.bankCode.toLowerCase(), config.bankName.toLowerCase()].includes(presented)
    ? config.bankName.toLowerCase()
    : presented;
}

export function transferIdentity(transfer: Transfer, config: TransferConfiguration): string {
  return JSON.stringify([
    bankName(transfer, config),
    transfer.account,
    transfer.direction,
    transfer.amount,
    transfer.code,
    transfer.reference,
    transfer.bankTransactionAt,
  ]);
}

export async function receive(
  db: SqlSession,
  transfer: Transfer,
  config: TransferConfiguration,
  correlationId?: string,
  options: { forceReview?: boolean } = {},
): Promise<boolean> {
  const group = transferIdentity(transfer, config);
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,84292))', [group]);
  const lockingKey = [transfer.namespace, transfer.providerId].join(':');
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,84291))', [lockingKey]);
  const prior = await receiptAlias(db, transfer);
  if (prior) return prior.verdict;
  const canonicalBank = bankName(transfer, config);
  const match = await db.query<MappingMatch>(
    'SELECT r.id,r.disposition,r.mapping_state, ' +
      'EXISTS(SELECT 1 FROM provider_event_aliases a WHERE a.receipt_id=r.id AND a.namespace=$1) AS same_source, ' +
      'EXISTS(SELECT 1 FROM provider_event_aliases a WHERE a.receipt_id=r.id AND a.namespace<>$1) AS other_source ' +
      'FROM receipts r WHERE lower(r.bank)=$2 AND r.account=$3 AND r.direction=$4 AND r.amount=$5 ' +
      'AND r.code IS NOT DISTINCT FROM $6 AND r.reference IS NOT DISTINCT FROM $7 AND r.bank_transaction_at=$8 ORDER BY r.id FOR UPDATE OF r',
    [
      transfer.namespace,
      canonicalBank,
      transfer.account,
      transfer.direction,
      transfer.amount,
      transfer.code,
      transfer.reference,
      transfer.bankTransactionAt,
    ],
  );
  const matches = match.rows;
  const mappedCandidate = matches.length === 1 ? matches[0] : undefined;
  if (
    !options.forceReview &&
    transfer.reference &&
    mappedCandidate?.other_source &&
    !mappedCandidate.same_source &&
    mappedCandidate.mapping_state !== 'ID_MAPPING_REVIEW'
  ) {
    if (transfer.namespace === 'API')
      await db.query(
        "UPDATE receipts SET mapping_state='MAPPED',api_transaction_id=$2,bank_account_id=$3 WHERE id=$1",
        [mappedCandidate.id, transfer.providerId, transfer.bankAccountId],
      );
    const verdict = mappedCandidate.disposition === 'ALLOCATED';
    await recordAlias(db, transfer, mappedCandidate.id, verdict);
    return verdict;
  }

  const ambiguous = !!options.forceReview || matches.some((row) => row.other_source);
  if (ambiguous && matches.length) {
    const ids = matches.map((row) => row.id);
    await db.query(
      "UPDATE receipts SET mapping_state='ID_MAPPING_REVIEW' WHERE id=ANY($1::uuid[])",
      [ids],
    );
    for (const id of ids)
      await db.query(
        "INSERT INTO payment_reviews(id,receipt_id,reason) VALUES ($1,$2,'ID_MAPPING_REVIEW') ON CONFLICT(receipt_id,reason) DO NOTHING",
        [randomUUID(), id],
      );
  }

  const candidates = transfer.code
    ? await db.query<{ id: string }>(
        'SELECT i.id FROM payment_attempt_intents i JOIN payment_attempts a ON i.id=a.id WHERE a.code=$1 FOR UPDATE OF i',
        [transfer.code],
      )
    : undefined;
  const linked = candidates?.rows[0] && (await readAttempt(db, 'a.id', candidates.rows[0].id));
  const at = (await db.query<{ at: Date }>('SELECT clock_timestamp() AS at')).rows[0].at;
  const status = ambiguous
    ? 'ID_MAPPING_REVIEW'
    : disposition(
        transfer,
        config,
        linked
          ? {
              ...linked,
              instructionsClosed: linked.instructions_closed,
              allocation: linked.allocation_id !== null,
            }
          : undefined,
        at,
      );
  const knownAttempt = ['WRONG_BANK', 'WRONG_ACCOUNT', 'OUTGOING_IGNORED', 'UNMATCHED'].includes(
    status,
  )
    ? undefined
    : linked;
  const receiptId = randomUUID();
  const mapped = transfer.namespace === 'API';
  const mapping = ambiguous ? 'ID_MAPPING_REVIEW' : mapped ? 'MAPPED' : 'WEBHOOK_ONLY';
  await db.query(
    'INSERT INTO receipts(id,amount,direction,bank,account,code,reference,bank_transaction_at,observed_at,attempt_id,disposition,mapping_state,api_transaction_id,bank_account_id)' +
      ' VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)',
    [
      receiptId,
      transfer.amount,
      transfer.direction,
      canonicalBank,
      transfer.account,
      transfer.code,
      transfer.reference,
      transfer.bankTransactionAt,
      at,
      knownAttempt?.id ?? null,
      status,
      mapping,
      mapped ? transfer.providerId : null,
      transfer.bankAccountId ?? null,
    ],
  );
  const verdict = status === 'ALLOCATED';
  await recordAlias(db, transfer, receiptId, verdict);
  if (status === 'ALLOCATED' && knownAttempt) {
    const allocationId = randomUUID();
    await db.query('INSERT INTO receipt_allocations(id,attempt_id,receipt_id) VALUES ($1,$2,$3)', [
      allocationId,
      knownAttempt.id,
      receiptId,
    ]);
    await db.query("UPDATE payment_attempts SET state='RECEIVED',updated_at=$2 WHERE id=$1", [
      knownAttempt.id,
      at,
    ]);
    await enqueue(
      db,
      'PaymentSucceeded',
      'allocation:' + allocationId,
      {
        bookingId: knownAttempt.booking_id,
        attemptId: knownAttempt.id,
        receiptId,
        bankTransactionAt: transfer.bankTransactionAt,
        observedAt: at.toISOString(),
        allocationId,
        amount: transfer.amount,
        currency: 'VND',
      },
      { correlationId: knownAttempt.saga_id, causationId: correlationId },
    );
  } else if (status === 'LATE_PAYMENT' && knownAttempt) {
    await enqueue(
      db,
      'ReceiptRequiresRefund',
      'late:' + receiptId,
      {
        bookingId: knownAttempt.booking_id,
        attemptId: knownAttempt.id,
        receiptId,
        amount: transfer.amount,
        currency: 'VND',
        reason: 'LATE_PAYMENT',
        mappingState: mapping,
      },
      { correlationId: knownAttempt.saga_id, causationId: correlationId },
    );
  } else if (status !== 'OUTGOING_IGNORED') {
    const reviewId = randomUUID();
    await db.query('INSERT INTO payment_reviews(id,receipt_id,reason) VALUES ($1,$2,$3)', [
      reviewId,
      receiptId,
      status,
    ]);
    if (knownAttempt) {
      if (status === 'AMOUNT_MISMATCH' && !knownAttempt.instructions_closed) {
        await db.query(
          "UPDATE payment_attempts SET state='REVIEW_REQUIRED',updated_at=$2 WHERE id=$1 AND state='AWAITING_TRANSFER'",
          [knownAttempt.id, at],
        );
      }
      await enqueue(
        db,
        'ReceiptReviewOpened',
        'review:' + reviewId,
        {
          bookingId: knownAttempt.booking_id,
          attemptId: knownAttempt.id,
          reviewId,
          reason: status,
        },
        { correlationId: knownAttempt.saga_id, causationId: correlationId },
      );
    }
  }
  return verdict;
}

import type { Pool, PoolClient } from 'pg';
import type { Message } from '../../../../packages/contracts/events/messages';
import { ApiError } from '../../../../packages/technical/http';
import { result } from '../../../../packages/technical/messaging';
import type { ProviderSetup } from './provider';

export type AttemptIntent = { id: string; booking_id: string; saga_id: string; instructions_closed: boolean };
export type Attempt = {
  id: string; booking_id: string; saga_id: string; owner_id: string; reservation_id: string;
  instructions_closed: boolean; amount: string; code: string; state: string; deadline: Date;
  allocation_id: string | null; receipt_id: string | null; updated_at: Date;
};
const attemptFields = 'a.id,i.booking_id,i.saga_id,a.owner_id,a.reservation_id,i.instructions_closed,a.amount::text,a.code,a.state,a.deadline,al.id AS allocation_id,al.receipt_id,a.updated_at';

export async function lockIntent(db: PoolClient, attempt: string, booking: string, saga: string): Promise<AttemptIntent> {
  await db.query('INSERT INTO payment_attempt_intents(id,booking_id,saga_id) VALUES ($1,$2,$3) ON CONFLICT(id) DO NOTHING',
    [attempt, booking, saga]);
  const { rows } = await db.query<AttemptIntent>('SELECT * FROM payment_attempt_intents WHERE id=$1 FOR UPDATE', [attempt]);
  const intent = rows[0];
  if (intent.booking_id !== booking || intent.saga_id !== saga) throw Error('Payment intent mismatch');
  return intent;
}

export async function closeInstructions(db: PoolClient, message: Message<'ClosePaymentAttempt'>): Promise<string[]> {
  const { attemptId, bookingId } = message.payload;
  await lockIntent(db, attemptId, bookingId, message.correlationId);
  await db.query('UPDATE payment_attempt_intents SET instructions_closed=true,updated_at=clock_timestamp() WHERE id=$1', [attemptId]);
  await db.query(
    "UPDATE payment_attempts SET state=CASE WHEN state IN ('RECEIVED','DECLINED_TEST') THEN state ELSE 'CLOSED' END,updated_at=clock_timestamp() WHERE id=$1",
    [attemptId],
  );
  const attempt = await readAttempt(db, 'a.id', attemptId);
  const id = await result(db, message, 'PaymentAttemptClosed', {
    bookingId, attemptId, instructionsClosed: true, currentState: attempt?.state ?? 'CLOSED',
    allocationId: attempt?.allocation_id ?? undefined, receiptId: attempt?.receipt_id ?? undefined,
  });
  return [id];
}

export async function preparePayment(db: PoolClient, message: Message<'PreparePayment'>, provider: ProviderSetup): Promise<string[]> {
  const { attemptId, bookingId, ownerId, amount, reservationId, holdExpiresAt } = message.payload;
  const intent = await lockIntent(db, attemptId, bookingId, message.correlationId);
  const at = (await db.query<{ at: Date }>('SELECT clock_timestamp() AS at')).rows[0].at;
  let reason: 'ATTEMPT_CLOSED' | 'DEADLINE_EXPIRED' | 'INVALID_SNAPSHOT' | undefined;
  if (intent.instructions_closed) reason = 'ATTEMPT_CLOSED';
  else if (at.getTime() >= Math.min(Date.parse(holdExpiresAt), Date.parse(message.deadline!))) reason = 'DEADLINE_EXPIRED';
  else if (provider.mode === 'disabled') reason = 'INVALID_SNAPSHOT';
  if (reason) return [await result(db, message, 'PaymentPreparationRejected', { attemptId, bookingId, reason })];
  await db.query(
    "INSERT INTO payment_attempts(id,owner_id,reservation_id,amount,code,state,deadline) VALUES ($1,$2,$3,$4,'BK'||lpad(nextval('payment_code_seq')::text,8,'0'),'AWAITING_TRANSFER',$5)",
    [attemptId, ownerId, reservationId, amount, holdExpiresAt],
  );
  return [await result(db, message, 'PaymentReady', { attemptId, bookingId, holdExpiresAt, state: 'AWAITING_TRANSFER' })];
}

export async function readAttempt(db: Pool | PoolClient, field: 'a.id' | 'a.code', value: string): Promise<Attempt | undefined> {
  return (await db.query<Attempt>('SELECT ' + attemptFields +
    ' FROM payment_attempts a JOIN payment_attempt_intents i ON i.id=a.id LEFT JOIN receipt_allocations al ON al.attempt_id=a.id WHERE ' + field + '=$1', [value])).rows[0];
}

export async function attemptView(db: Pool | PoolClient, id: string, provider: ProviderSetup, owner?: string, internal = false) {
  const attempt = await readAttempt(db, 'a.id', id);
  if (!attempt || (owner && attempt.owner_id !== owner)) throw new ApiError(404, 'NOT_FOUND', 'Payment attempt not found.');
  const canPay = !attempt.instructions_closed && ['AWAITING_TRANSFER', 'REVIEW_REQUIRED'].includes(attempt.state) &&
    attempt.deadline.getTime() > Date.now();
  const { rows } = await db.query<{ reviewId: string; reason: string }>(
    'SELECT r.id AS "reviewId",r.reason FROM payment_reviews r JOIN receipts t ON t.id=r.receipt_id WHERE t.attempt_id=$1 AND r.state=$2 ORDER BY r.created_at,r.id',
    [id, 'OPEN'],
  );
  const refunds = await db.query(
    'SELECT f.id AS "refundId",f.receipt_id AS "receiptId",f.state,f.amount::text,f.updated_at AS "updatedAt" ' +
    'FROM payment_refunds f JOIN receipts r ON r.id=f.receipt_id WHERE r.attempt_id=$1 ORDER BY f.created_at,f.id', [id],
  );
  return {
    attemptId: id, bookingId: attempt.booking_id, state: attempt.state,
    amount: attempt.amount, currency: 'VND', deadline: attempt.deadline.toISOString(),
    instructionsClosed: attempt.instructions_closed, updatedAt: attempt.updated_at,
    instruction: !internal && canPay ? provider.instruction(attempt.amount, attempt.code, attempt.deadline) : null,
    financialSummary: { allocationId: attempt.allocation_id, reviews: rows, refunds: refunds.rows },
    ...(internal ? { receiptId: attempt.receipt_id } : {}),
  };
}

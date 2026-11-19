import { paymentSession } from '../database/payment-session';
import type { Database, SqlSession } from '../../platform/database';
import type { Message } from '../../contracts/events/messages';

import { result } from '../../platform/messaging';
import type { ProviderSetup } from '../providers/sepay-provider';

export type AttemptIntent = {
  id: string;
  booking_id: string;
  saga_id: string;
  instructions_closed: boolean;
};
export type Attempt = {
  id: string;
  booking_id: string;
  saga_id: string;
  owner_id: string;
  reservation_id: string;
  instructions_closed: boolean;
  amount: string;
  code: string;
  state: string;
  deadline: Date;
  allocation_id: string | null;
  receipt_id: string | null;
  updated_at: Date;
};
const attemptFields =
  'a.id,i.booking_id,i.saga_id,a.owner_id,a.reservation_id,i.instructions_closed,a.amount::text,a.code,a.state,a.deadline,al.id AS allocation_id,al.receipt_id,a.updated_at';

export async function lockIntent(
  db: SqlSession,
  attempt: string,
  booking: string,
  saga: string,
): Promise<AttemptIntent> {
  await db.query(
    'INSERT INTO payment_attempt_intents(id,booking_id,saga_id) VALUES ($1,$2,$3) ON CONFLICT(id) DO NOTHING',
    [attempt, booking, saga],
  );
  const { rows } = await db.query<AttemptIntent>(
    'SELECT * FROM payment_attempt_intents WHERE id=$1 FOR UPDATE',
    [attempt],
  );
  const intent = rows[0];
  if (intent.booking_id !== booking || intent.saga_id !== saga)
    throw Error('Payment intent mismatch');
  return intent;
}

export async function closeInstructions(
  db: SqlSession,
  message: Message<'ClosePaymentAttempt'>,
): Promise<string[]> {
  const { attemptId, bookingId } = message.payload;
  await lockIntent(db, attemptId, bookingId, message.correlationId);
  await db.query(
    'UPDATE payment_attempt_intents SET instructions_closed=true,updated_at=clock_timestamp() WHERE id=$1',
    [attemptId],
  );
  await db.query(
    "UPDATE payment_attempts SET state=CASE WHEN state IN ('RECEIVED','DECLINED_TEST') THEN state ELSE 'CLOSED' END,updated_at=clock_timestamp() WHERE id=$1",
    [attemptId],
  );
  const attempt = await readAttempt(db, 'a.id', attemptId);
  const id = await result(db, message, 'PaymentAttemptClosed', {
    bookingId,
    attemptId,
    instructionsClosed: true,
    currentState: attempt?.state ?? 'CLOSED',
    allocationId: attempt?.allocation_id ?? undefined,
    receiptId: attempt?.receipt_id ?? undefined,
  });
  return [id];
}

export async function preparePayment(
  db: SqlSession,
  message: Message<'PreparePayment'>,
  provider: ProviderSetup,
): Promise<string[]> {
  const { attemptId, bookingId, ownerId, amount, reservationId, holdExpiresAt } = message.payload;
  const intent = await lockIntent(db, attemptId, bookingId, message.correlationId);
  const at = (await db.query<{ at: Date }>('SELECT clock_timestamp() AS at')).rows[0].at;
  let reason: 'ATTEMPT_CLOSED' | 'DEADLINE_EXPIRED' | 'INVALID_SNAPSHOT' | undefined;
  if (intent.instructions_closed) reason = 'ATTEMPT_CLOSED';
  else if (at.getTime() >= Math.min(Date.parse(holdExpiresAt), Date.parse(message.deadline!)))
    reason = 'DEADLINE_EXPIRED';
  else if (provider.mode === 'disabled') reason = 'INVALID_SNAPSHOT';
  if (reason)
    return [
      await result(db, message, 'PaymentPreparationRejected', { attemptId, bookingId, reason }),
    ];
  const {
    rows: [{ code }],
  } = await db.query<{ code: string }>(
    "SELECT 'BK'||lpad(nextval('payment_code_seq')::text,8,'0') AS code",
  );
  await paymentSession(db).paymentAttempt.create({
    data: {
      id: attemptId,
      ownerId,
      reservationId,
      amount: BigInt(amount),
      code,
      state: 'AWAITING_TRANSFER',
      deadline: new Date(holdExpiresAt),
    },
  });
  return [
    await result(db, message, 'PaymentReady', {
      attemptId,
      bookingId,
      holdExpiresAt,
      state: 'AWAITING_TRANSFER',
    }),
  ];
}

export async function readAttempt(
  db: Database | SqlSession,
  field: 'a.id' | 'a.code',
  value: string,
): Promise<Attempt | undefined> {
  return (
    await db.query<Attempt>(
      'SELECT ' +
        attemptFields +
        ' FROM payment_attempts a JOIN payment_attempt_intents i ON i.id=a.id LEFT JOIN receipt_allocations al ON al.attempt_id=a.id WHERE ' +
        field +
        '=$1',
      [value],
    )
  ).rows[0];
}

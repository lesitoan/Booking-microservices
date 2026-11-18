import type { PoolClient } from 'pg';
import type { Message } from '../../../../packages/contracts/events/messages';
import { result } from '../../../../packages/technical/messaging';

export type AttemptIntent = { id: string; booking_id: string; saga_id: string; instructions_closed: boolean };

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
  const { rows } = await db.query<{ state: string }>(
    "UPDATE payment_attempts SET state=CASE WHEN state='RECEIVED' THEN state ELSE 'CLOSED' END,updated_at=clock_timestamp() WHERE id=$1 RETURNING state",
    [attemptId],
  );
  const id = await result(db, message, 'PaymentAttemptClosed', {
    bookingId, attemptId, instructionsClosed: true, currentState: rows[0]?.state ?? 'CLOSED',
  });
  return [id];
}

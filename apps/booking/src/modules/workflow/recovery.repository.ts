import { randomUUID } from 'node:crypto';
import type { SqlSession } from '../../platform/database';
import type { Message } from '../../contracts/events/messages';
import { enqueue } from '../../platform/messaging';
import type { Booking, Saga } from './bookings.repository';

type RefundResult = Message<'RefundSucceeded' | 'RefundPending' | 'RefundRequiresAttention'>;
type Recovery = {
  id: string;
  receipt_id: string;
  amount: string;
  compensation_key: string;
  state: string;
};

export async function stageRecovery(
  db: SqlSession,
  booking: Booking,
  receiptId: string,
  amount: string,
) {
  await db.query(
    "INSERT INTO booking_recovery(id,booking_id,receipt_id,compensation_key,amount,state) VALUES ($1,$2,$3,$4,$5,'WAIT_CLOSE') ON CONFLICT(receipt_id) DO NOTHING",
    [randomUUID(), booking.id, receiptId, 'booking-refund:' + receiptId, amount],
  );
}

export async function issueRefunds(
  db: SqlSession,
  booking: Booking,
  saga: Saga,
): Promise<string[]> {
  if (booking.state === 'CONFIRMED' || !booking.reservation_proof || !booking.instructions_closed)
    return [];
  const proof = booking.reservation_proof;
  const { rows } = await db.query<Recovery>(
    "SELECT id,receipt_id,amount::text,compensation_key FROM booking_recovery WHERE booking_id=$1 AND state='WAIT_CLOSE' ORDER BY id FOR UPDATE",
    [booking.id],
  );
  const messages = [];
  for (const work of rows) {
    const messageId = await enqueue(
      db,
      'RefundReceipt',
      'refund:' + work.compensation_key,
      {
        bookingId: booking.id,
        recoveryWorkflowId: work.id,
        receiptId: work.receipt_id,
        compensationKey: work.compensation_key,
        amount: work.amount,
        currency: 'VND',
        reason: booking.reason_code ?? 'LATE_PAYMENT',
        reservationClosedProof: proof,
      },
      { correlationId: saga.id, causationId: proof.resultMessageId },
    );
    messages.push(messageId);
    await db.query(
      "UPDATE booking_recovery SET state='REFUND_PENDING',reservation_proof=$2,updated_at=clock_timestamp() WHERE id=$1",
      [work.id, JSON.stringify(proof)],
    );
    await db.query(
      "INSERT INTO saga_steps(saga_id,kind,message_id,detail) VALUES ($1,'RefundReceipt.v1',$2,$3)",
      [
        saga.id,
        messageId,
        JSON.stringify({ receiptId: work.receipt_id, recoveryWorkflowId: work.id }),
      ],
    );
  }
  if (messages.length) {
    booking.state = 'REFUND_PENDING';
    if (saga.state === 'COMPENSATING') saga.state = 'WAIT_REFUND';
  }
  return messages;
}

export async function applyRefund(
  db: SqlSession,
  booking: Booking,
  saga: Saga,
  message: RefundResult,
): Promise<void> {
  const payload = message.payload;
  const {
    rows: [record],
  } = await db.query<Recovery>(
    'SELECT id,receipt_id,amount::text,compensation_key,state FROM booking_recovery WHERE booking_id=$1 AND receipt_id=$2 AND compensation_key=$3 FOR UPDATE',
    [booking.id, payload.receiptId, payload.compensationKey],
  );
  if (
    !record ||
    record.state === 'SUCCEEDED' ||
    record.state === 'TERMINAL_REVIEW' ||
    booking.state === 'CONFIRMED'
  )
    return;
  if (message.type === 'RefundSucceeded.v1' && record.amount !== message.payload.amount)
    throw new Error('Refund amount mismatch');
  let state = record.state;
  switch (message.type) {
    case 'RefundPending.v1':
      break;
    case 'RefundRequiresAttention.v1':
      state = message.payload.terminal ? 'TERMINAL_REVIEW' : 'MANUAL_REVIEW';
      break;
    case 'RefundSucceeded.v1':
      state = 'SUCCEEDED';
      break;
  }
  await db.query(
    'UPDATE booking_recovery SET state=$2,refund_id=$3,updated_at=clock_timestamp() WHERE id=$1',
    [record.id, state, payload.refundId],
  );
  const {
    rows: [summary],
  } = await db.query<{ pending: boolean; review: boolean }>(
    "SELECT bool_or(state<>'SUCCEEDED') AS pending,bool_or(state IN ('MANUAL_REVIEW','TERMINAL_REVIEW')) AS review FROM booking_recovery WHERE booking_id=$1",
    [booking.id],
  );
  if (summary.review) {
    booking.state = 'MANUAL_REVIEW';
    if (saga.state === 'WAIT_REFUND') saga.state = 'NEEDS_ATTENTION';
  } else if (summary.pending) {
    booking.state = 'REFUND_PENDING';
  } else {
    booking.state = 'CANCELLED';
    if (saga.state === 'WAIT_REFUND' || saga.state === 'NEEDS_ATTENTION')
      saga.state = 'COMPENSATED';
  }
}

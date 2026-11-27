import type { SqlSession } from '../../platform/database';
import { ApiError } from '../../platform/http';

type Gate = {
  version: number;
  blocked: boolean;
  blockingBookingId: string | null;
  blockingState: string | null;
};

async function ownerGate(db: SqlSession, ownerId: string) {
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended('account-booking:' || $1::text, 0))", [ownerId]);
  return (await db.query<Gate>(
    'SELECT version,blocked,blocking_booking_id AS "blockingBookingId",blocking_state AS "blockingState" ' +
      'FROM account_booking_gates WHERE owner_id=$1',
    [ownerId],
  )).rows[0];
}

export async function assertOwnerCanBook(db: SqlSession, ownerId: string) {
  if ((await ownerGate(db, ownerId))?.blocked)
    throw new ApiError(403, 'ACCOUNT_LOCKED', 'This account cannot create a booking.');
}

export async function setOwnerGate(db: SqlSession, ownerId: string, version: number, blocked: boolean) {
  const existing = await ownerGate(db, ownerId);
  if (existing && existing.version > version)
    throw new ApiError(409, 'ACCOUNT_OPERATION_STALE', 'A newer account operation exists.');
  if (existing?.version === version) return existing;

  const blocker = blocked ? (await db.query<{ id: string; state: string }>(
    `SELECT id,state FROM bookings WHERE owner_id=$1 AND (
      state IN ('PENDING_HOLD','AWAITING_PAYMENT','PAYMENT_PROCESSING','CONFIRMING','CANCELLING')
      OR (
        state IN ('CONFIRMED','MANUAL_REVIEW') AND checked_out_at IS NULL
        AND (checked_in_at IS NOT NULL OR (confirmed_at IS NOT NULL AND scheduled_check_out_at > clock_timestamp()))
      )
      OR (state='MANUAL_REVIEW' AND reservation_proof IS NULL AND hold_expires_at > clock_timestamp())
    ) ORDER BY created_at DESC,id LIMIT 1`,
    [ownerId],
  )).rows[0] : undefined;
  const result: Gate = {
    version, blocked: blocked && !blocker,
    blockingBookingId: blocker?.id ?? null, blockingState: blocker?.state ?? null,
  };
  await db.query(
    'INSERT INTO account_booking_gates(owner_id,version,blocked,blocking_booking_id,blocking_state) VALUES($1,$2,$3,$4,$5) ' +
      'ON CONFLICT(owner_id) DO UPDATE SET version=excluded.version,blocked=excluded.blocked,' +
      'blocking_booking_id=excluded.blocking_booking_id,blocking_state=excluded.blocking_state',
    [ownerId, version, result.blocked, result.blockingBookingId, result.blockingState],
  );
  return result;
}

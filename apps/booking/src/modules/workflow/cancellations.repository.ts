import type { SqlSession } from '../../platform/database';

export type Cancellation = {
  id: string;
  requested_at: Date;
  source: 'CUSTOMER' | 'ADMIN';
  reason: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  refund_percent: 0 | 80 | 100;
  refund_amount: string;
  refund_state: 'PENDING' | 'SUCCEEDED' | 'REQUIRES_ATTENTION' | null;
  refund_id: string | null;
  decided_at: Date | null;
  decision_reason: string | null;
};

export async function latestCancellation(db: SqlSession, bookingId: string) {
  const { rows } = await db.query<Cancellation>(
    "SELECT id,requested_at,source,reason,status,refund_percent,refund_amount::text,refund_state,refund_id,decided_at,decision_reason FROM booking_cancellations WHERE booking_id=$1 ORDER BY (status <> 'REJECTED') DESC, requested_at DESC, id LIMIT 1",
    [bookingId],
  );
  return rows[0];
}

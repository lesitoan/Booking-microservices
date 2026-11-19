import type { Database } from './database';

type Worker = 'booking' | 'inventory' | 'payment';
const extra: Record<Worker, string> = {
  booking:
    'SELECT count(*)::int AS sagas_open,coalesce(max(extract(epoch FROM (clock_timestamp()-updated_at))),0)::int AS oldest_saga_seconds ' +
    "FROM booking_sagas WHERE state NOT IN ('COMPLETED','COMPENSATED','FAILED')",
  inventory:
    "SELECT count(*)::int AS room_conflicts_recent FROM outbox WHERE created_at > clock_timestamp()-interval '1 minute' " +
    "AND envelope->>'type'='RoomHoldRejected.v1' AND envelope->'payload'->>'reason'='ROOM_UNAVAILABLE'",
  payment:
    "SELECT (SELECT count(*)::int FROM payment_reviews WHERE state='OPEN') AS receipt_reviews," +
    'count(*)::int AS refunds_open,coalesce(max(extract(epoch FROM (clock_timestamp()-created_at))),0)::int AS oldest_refund_seconds ' +
    "FROM payment_refunds WHERE state IN ('INTENT_STORED','SUBMITTING','PENDING','UNKNOWN')",
};

export function startMetrics(service: Worker, pool: Database): () => Promise<void> {
  let current: Promise<void> | undefined;
  const interval = setInterval(() => {
    if (current) return;
    current = (async () => {
      const [outbox, domain] = await Promise.all([
        pool.query(
          'SELECT count(*)::int AS outbox_pending,coalesce(max(extract(epoch FROM (clock_timestamp()-created_at))),0)::int AS oldest_outbox_seconds FROM outbox WHERE sent_at IS NULL',
        ),
        pool.query(extra[service]),
      ]);
      process.stdout.write(
        JSON.stringify({ service, event: 'HEALTH_METRICS', ...outbox.rows[0], ...domain.rows[0] }) +
          '\n',
      );
    })()
      .catch(() => undefined)
      .finally(() => {
        current = undefined;
      });
  }, 30000).unref();
  return async () => {
    clearInterval(interval);
    await current;
  };
}

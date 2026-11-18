import type { Pool } from 'pg';
import type { Message } from '../contracts/events/messages';
import { profile } from './config';

type Point = 'AFTER_PUBLISH_CONFIRM' | 'AFTER_CONSUMER_COMMIT';
const enabled = profile() === 'test';

export async function checkpoint(pool: Pool, point: Point, message: Message) {
  if (!enabled || !message.payload.bookingId) return;
  const hit = await pool.query(
    'UPDATE test_runtime_faults SET fired_at=clock_timestamp() WHERE point=$1 AND message_type=$2 AND booking_id=$3 AND fired_at IS NULL RETURNING 1',
    [point, message.type, message.payload.bookingId],
  );
  if (!hit.rowCount) return;
  process.stderr.write(JSON.stringify({ level: 'warn', code: 'TEST_FAULT', point, messageId: message.messageId }) + '\n');
  process.exit(75);
}

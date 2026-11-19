import type { Database } from './database';
import { setTimeout as wait } from 'node:timers/promises';
import type { Message } from '../contracts/events/messages';
import { profile } from './config';

type CrashPoint = 'AFTER_PUBLISH_CONFIRM' | 'AFTER_CONSUMER_COMMIT';
type Fault = CrashPoint | 'BEFORE_CONSUMER_COMMIT' | 'AFTER_HTTP_COMMIT';
type Pause = 'PAUSE_OUTBOX' | 'PAUSE_EXPIRY';
const enabled = profile() === 'test';

async function consumeFault(
  pool: Database,
  point: Fault,
  type: string,
  id: string,
): Promise<boolean> {
  if (!enabled) return false;
  const hit = await pool.query(
    'UPDATE test_runtime_faults SET fired_at=clock_timestamp(),remaining=remaining-1 WHERE point=$1 AND message_type=$2 AND booking_id=$3 AND remaining>0 RETURNING 1',
    [point, type, id],
  );
  return !!hit.rowCount;
}

export async function paused(
  pool: Database,
  point: Pause,
  type: string,
  id: string,
): Promise<boolean> {
  if (!enabled) return false;
  const result = await pool.query(
    'SELECT 1 FROM test_runtime_faults WHERE point=$1 AND message_type=$2 AND booking_id=$3 AND remaining>0',
    [point, type, id],
  );
  return !!result.rowCount;
}

export async function checkpoint(
  pool: Database,
  point: CrashPoint,
  message: Message,
): Promise<void> {
  if (
    !message.payload.bookingId ||
    !(await consumeFault(pool, point, message.type, message.payload.bookingId))
  )
    return;
  process.stderr.write(
    JSON.stringify({ level: 'warn', code: 'TEST_FAULT', point, messageId: message.messageId }) +
      '\n',
  );
  process.exit(75);
}

export async function failBeforeConsume(pool: Database, message: Message): Promise<void> {
  if (
    message.payload.bookingId &&
    (await consumeFault(pool, 'BEFORE_CONSUMER_COMMIT', message.type, message.payload.bookingId))
  ) {
    throw Error('Test interruption before consumer transaction');
  }
}

export async function delayBookingResponse(pool: Database, quoteId: string): Promise<void> {
  if (await consumeFault(pool, 'AFTER_HTTP_COMMIT', 'CreateBooking', quoteId)) await wait(6500);
}

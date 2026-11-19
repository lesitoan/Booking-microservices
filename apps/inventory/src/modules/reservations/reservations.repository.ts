import { Inject, Injectable } from '@nestjs/common';
import { DATABASE } from '../../platform/database';
import type { Database, SqlSession } from '../../platform/database';
import type { Message, Payload } from '../../contracts/events/messages';
import { transaction } from '../../platform/db';
import { ApiError } from '../../platform/http';
import { paused } from '../../platform/faults';
import { enqueue, result } from '../../platform/messaging';
import { type Quote } from '../../domain/catalog';
import { expired, holdSeconds } from '../../domain/reservation';

export type IntentState = 'HELD' | 'CLOSED' | 'REJECTED' | 'CONFIRMED';
export type State = 'HELD' | 'CONFIRMED' | 'RELEASED' | 'EXPIRED';
export type Intent = {
  id: string; room_id: string; quote_id: string; booking_id: string; state: IntentState;
  version: number; correlation_id: string; updated_at: Date;
};
export type Reservation = {
  id: string; state: State; check_in: string; check_out: string;
  expires_at: Date; held_at: Date; updated_at: Date; confirmed_at: Date | null;
};
export type Keys = { reservationId: string; roomId: string; bookingId: string };
export type QuoteRow = { snapshot: Quote; owner_id: string; expires_at: Date };
export const notFound = () => new ApiError(404, 'NOT_FOUND', 'Reservation not found.');

export async function now(db: SqlSession): Promise<Date> {
  return (await db.query<{ value: Date }>('SELECT clock_timestamp() AS value')).rows[0].value;
}

export async function lockRoom(db: SqlSession, roomId: string) {
  const profile = await db.query<{ accepting_bookings: boolean }>(
    'SELECT accepting_bookings FROM property_profile WHERE singleton FOR SHARE',
  );
  const room = await db.query<{ active: boolean; capacity: number }>('SELECT active,capacity FROM rooms WHERE id=$1 FOR UPDATE', [roomId]);
  return { property: profile.rows[0], room: room.rows[0] };
}

export async function intent(db: Database | SqlSession, id: string, lock = false) {
  return (await db.query<Intent>('SELECT * FROM reservation_intents WHERE id=$1' + (lock ? ' FOR UPDATE' : ''), [id])).rows[0];
}

export async function reservation(db: Database | SqlSession, id: string, lock = false) {
  return (await db.query<Reservation>(
    'SELECT id,state,check_in::text,check_out::text,held_at,expires_at,updated_at,confirmed_at FROM reservations WHERE id=$1' +
    (lock ? ' FOR UPDATE' : ''), [id],
  )).rows[0];
}

export function sameIdentity(previous: Intent, keys: Keys & { quoteId?: string }): boolean {
  return previous.booking_id === keys.bookingId && previous.room_id === keys.roomId &&
    (!keys.quoteId || previous.quote_id === keys.quoteId);
}

export async function closeExpired(db: SqlSession, roomId: string, at: Date): Promise<void> {
  const { rows } = await db.query<{ id: string; expires_at: Date }>(
    "UPDATE reservations SET state='EXPIRED',updated_at=$2 WHERE room_id=$1 AND state='HELD' AND expires_at<=$2 RETURNING id,expires_at",
    [roomId, at],
  );
  for (const item of rows) {
    const { rows: [closed] } = await db.query<Intent>(
      "UPDATE reservation_intents SET state='CLOSED',version=version+1,updated_at=$2 WHERE id=$1 RETURNING *", [item.id, at],
    );
    await enqueue(db, 'ReservationExpired', 'expire:' + item.id, {
      bookingId: closed.booking_id, reservationId: item.id, roomId, expiresAt: item.expires_at.toISOString(),
      expiredAt: at.toISOString(), version: closed.version,
    }, { correlationId: closed.correlation_id });
  }
}

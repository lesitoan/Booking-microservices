import { Inject, Injectable } from '@nestjs/common';
import { DATABASE } from '../../../../packages/technical/database';
import type { Database, SqlSession } from '../../../../packages/technical/database';
import type { Message, Payload } from '../../../../packages/contracts/events/messages';
import { transaction } from '../../../../packages/technical/db';
import { ApiError } from '../../../../packages/technical/http';
import { paused } from '../../../../packages/technical/faults';
import { enqueue, result } from '../../../../packages/technical/messaging';
import { type Quote } from '../core/catalog';
import { expired, holdSeconds } from '../core/reservation';

type IntentState = 'HELD' | 'CLOSED' | 'REJECTED' | 'CONFIRMED';
type State = 'HELD' | 'CONFIRMED' | 'RELEASED' | 'EXPIRED';
type Intent = {
  id: string; room_id: string; quote_id: string; booking_id: string; state: IntentState;
  version: number; correlation_id: string; updated_at: Date;
};
type Reservation = {
  id: string; state: State; check_in: string; check_out: string;
  expires_at: Date; held_at: Date; updated_at: Date; confirmed_at: Date | null;
};
type Keys = { reservationId: string; roomId: string; bookingId: string };
type QuoteRow = { snapshot: Quote; owner_id: string; expires_at: Date };
const notFound = () => new ApiError(404, 'NOT_FOUND', 'Reservation not found.');

async function now(db: SqlSession): Promise<Date> {
  return (await db.query<{ value: Date }>('SELECT clock_timestamp() AS value')).rows[0].value;
}

async function lockRoom(db: SqlSession, roomId: string) {
  const profile = await db.query<{ accepting_bookings: boolean }>(
    'SELECT accepting_bookings FROM property_profile WHERE singleton FOR SHARE',
  );
  const room = await db.query<{ active: boolean; capacity: number }>('SELECT active,capacity FROM rooms WHERE id=$1 FOR UPDATE', [roomId]);
  return { property: profile.rows[0], room: room.rows[0] };
}

async function intent(db: Database | SqlSession, id: string, lock = false) {
  return (await db.query<Intent>('SELECT * FROM reservation_intents WHERE id=$1' + (lock ? ' FOR UPDATE' : ''), [id])).rows[0];
}

async function reservation(db: Database | SqlSession, id: string, lock = false) {
  return (await db.query<Reservation>(
    'SELECT id,state,check_in::text,check_out::text,held_at,expires_at,updated_at,confirmed_at FROM reservations WHERE id=$1' +
    (lock ? ' FOR UPDATE' : ''), [id],
  )).rows[0];
}

function sameIdentity(previous: Intent, keys: Keys & { quoteId?: string }): boolean {
  return previous.booking_id === keys.bookingId && previous.room_id === keys.roomId &&
    (!keys.quoteId || previous.quote_id === keys.quoteId);
}

async function closeExpired(db: SqlSession, roomId: string, at: Date): Promise<void> {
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

@Injectable()
export class Reservations {
  private expiryJob?: Promise<void>;
  private timer?: NodeJS.Timeout;

  constructor(@Inject(DATABASE) private readonly pool: Database) {}

  start(): void {
    this.timer = setInterval(() => {
      if (this.expiryJob) return;
      this.expiryJob = this.expire().catch(() => {
        process.stderr.write(JSON.stringify({ level: 'warn', service: 'inventory', code: 'EXPIRY_RETRY' }) + '\n');
      }).finally(() => { this.expiryJob = undefined; });
    }, 1000).unref();
  }

  async close(): Promise<void> {
    clearInterval(this.timer);
    await this.expiryJob;
  }

  private async expire(): Promise<void> {
    const { rows } = await this.pool.query<{ room_id: string }>(
      "SELECT room_id FROM reservations WHERE state='HELD' AND expires_at <= clock_timestamp() GROUP BY room_id ORDER BY min(expires_at) LIMIT 30",
    );
    for (const { room_id } of rows) {
      if (await paused(this.pool, 'PAUSE_EXPIRY', 'ReservationExpired.v1', room_id)) continue;
      await transaction(this.pool, async db => {
        await lockRoom(db, room_id);
        await closeExpired(db, room_id, await now(db));
      });
    }
  }

  async handle(db: SqlSession, message: Message): Promise<string[]> {
    switch (message.type) {
      case 'HoldRoom.v1': return [await this.hold(db, message)];
      case 'ConfirmReservation.v1': return [await this.confirm(db, message)];
      case 'ReleaseReservation.v1': return [await this.release(db, message)];
      default: throw new Error('Unexpected Inventory command');
    }
  }

  private async hold(db: SqlSession, message: Message<'HoldRoom'>): Promise<string> {
    const { reservationId, bookingId, roomId, quoteId, ownerId } = message.payload;
    const keys = { reservationId, bookingId, roomId, quoteId };
    const locked = await lockRoom(db, roomId);
    const at = await now(db);
    const previous = await intent(db, reservationId, true);
    const reject = async (reason: string, store = true) => {
      if (store) await db.query(
        "INSERT INTO reservation_intents(id,booking_id,quote_id,room_id,state,updated_at,correlation_id) VALUES ($1,$2,$3,$4,'REJECTED',$5,$6) ON CONFLICT DO NOTHING",
        [reservationId, bookingId, quoteId, roomId, at, message.correlationId],
      );
      return result(db, message, 'RoomHoldRejected', { ...keys, reason });
    };
    if (previous) return reject('INTENT_CLOSED', false);
    const { rows: [quote] } = await db.query<QuoteRow>('SELECT snapshot,owner_id,expires_at FROM quotes WHERE id=$1 AND room_id=$2', [quoteId, roomId]);
    if (!quote || quote.owner_id !== ownerId) return reject('QUOTE_EXPIRED');
    if (expired(quote.expires_at, at) || expired(new Date(message.deadline!), at)) return reject('QUOTE_EXPIRED');
    if (!locked.room?.active) return reject('ROOM_INACTIVE');
    if (!locked.property?.accepting_bookings) return reject('PROPERTY_NOT_ACCEPTING_BOOKINGS');
    if (quote.snapshot.guestCount > locked.room.capacity) return reject('CAPACITY_EXCEEDED');
    await closeExpired(db, roomId, at);
    const prior = await db.query('SELECT 1 FROM reservation_intents WHERE quote_id=$1 OR booking_id=$2 LIMIT 1', [quoteId, bookingId]);
    if (prior.rowCount) return reject('QUOTE_ALREADY_USED');
    const { checkIn, checkOut, nights, nightlyPrices, totalAmount, currency, guestCount } = quote.snapshot;
    const busy = await db.query(
      "SELECT 1 FROM reservations WHERE room_id=$1 AND state IN ('HELD','CONFIRMED') AND stay && daterange($2::date,$3::date,'[)') LIMIT 1",
      [roomId, checkIn, checkOut],
    );
    if (busy.rowCount) return reject('ROOM_UNAVAILABLE');
    const expiresAt = new Date(at.getTime() + holdSeconds * 1000);
    await db.query("INSERT INTO reservation_intents(id,booking_id,quote_id,room_id,state,updated_at,correlation_id) VALUES ($1,$2,$3,$4,'HELD',$5,$6)",
      [reservationId, bookingId, quoteId, roomId, at, message.correlationId]);
    await db.query('SAVEPOINT allocate_room');
    try {
      await db.query("INSERT INTO reservations(id,room_id,check_in,check_out,state,held_at,expires_at,updated_at) VALUES ($1,$2,$3,$4,'HELD',$5,$6,$5)",
        [reservationId, roomId, checkIn, checkOut, at, expiresAt]);
    } catch (error) {
      await db.query('ROLLBACK TO SAVEPOINT allocate_room');
      if ((error as { code?: string }).code !== '23P01') throw error;
      await db.query("UPDATE reservation_intents SET state='REJECTED' WHERE id=$1", [reservationId]);
      return reject('ROOM_UNAVAILABLE', false);
    } finally {
      await db.query('RELEASE SAVEPOINT allocate_room');
    }
    return result(db, message, 'RoomHeld', {
      ...keys, ownerId, stay: { checkIn, checkOut }, guestCount,
      snapshot: { nights, nightlyPrices, totalAmount, currency }, heldAt: at.toISOString(),
      expiresAt: expiresAt.toISOString(), reservationVersion: 1,
    });
  }

  private async confirm(db: SqlSession, message: Message<'ConfirmReservation'>): Promise<string> {
    const { reservationId, bookingId, roomId, amount } = message.payload;
    const keys = { reservationId, bookingId, roomId };
    await lockRoom(db, roomId);
    const at = await now(db);
    await closeExpired(db, roomId, at);
    const previous = await intent(db, reservationId, true);
    const current = previous && sameIdentity(previous, keys) ? await reservation(db, reservationId, true) : undefined;
    const reject = (reason: string) => result(db, message, 'ReservationConfirmationRejected', {
      ...keys, currentStatus: current?.state ?? 'MISSING',
      intentStatus: current || (previous && sameIdentity(previous, keys)) ? previous.state : 'MISSING',
      reason, observedAt: at.toISOString(), version: current ? previous.version : 1,
    });
    if (!current) return reject('RESERVATION_NOT_FOUND');
    if (current.state === 'CONFIRMED') return result(db, message, 'ReservationConfirmed', {
      bookingId, reservationId, confirmedAt: current.confirmed_at!.toISOString(), reservationVersion: previous.version,
    });
    if (current.state !== 'HELD' || expired(current.expires_at, at)) return reject('HOLD_EXPIRED');
    if (expired(new Date(message.deadline!), at)) return reject('DEADLINE_EXPIRED');
    const snapshot = await db.query<{ total: string }>("SELECT snapshot->>'totalAmount' AS total FROM quotes WHERE id=$1", [previous.quote_id]);
    if (snapshot.rows[0]?.total !== amount) return reject('INVALID_PAYMENT_PROOF');

    await db.query("UPDATE reservations SET state='CONFIRMED',confirmed_at=$2,updated_at=$2 WHERE id=$1", [reservationId, at]);
    await db.query("UPDATE reservation_intents SET state='CONFIRMED',version=version+1,updated_at=$2 WHERE id=$1", [reservationId, at]);
    return result(db, message, 'ReservationConfirmed', {
      bookingId, reservationId, confirmedAt: at.toISOString(), reservationVersion: previous.version + 1,
    });
  }

  private async release(db: SqlSession, message: Message<'ReleaseReservation'>): Promise<string> {
    const { reservationId, bookingId, roomId, quoteId } = message.payload;
    const keys = { reservationId, bookingId, roomId };
    await lockRoom(db, roomId);
    const at = await now(db);
    await closeExpired(db, roomId, at);
    const previous = await intent(db, reservationId, true);
    let closure: Payload<'ReservationClosed'>['closure'];
    let version = previous?.version ?? 1;
    if (!previous) {
      await db.query("INSERT INTO reservation_intents(id,booking_id,quote_id,room_id,state,updated_at,correlation_id) VALUES ($1,$2,$3,$4,'CLOSED',$5,$6)",
        [reservationId, bookingId, quoteId, roomId, at, message.correlationId]);
      closure = 'CLOSED_BEFORE_HOLD';
    } else {
      if (!sameIdentity(previous, { ...keys, quoteId })) throw Error('Intent identity mismatch');
      const current = await reservation(db, reservationId, true);
      if (current?.state === 'CONFIRMED') return result(db, message, 'ReservationReleaseRejected', {
        ...keys, currentStatus: 'CONFIRMED', reason: 'NOT_RELEASABLE_CONFIRMED', version,
      });
      closure = current?.state === 'EXPIRED' ? 'EXPIRED' : 'ALREADY_CLOSED';
      if (current?.state === 'HELD') {
        await db.query("UPDATE reservations SET state='RELEASED',updated_at=$2 WHERE id=$1", [reservationId, at]);
        closure = 'RELEASED';
      }
      if (previous.state !== 'CLOSED') {
        await db.query("UPDATE reservation_intents SET state='CLOSED',version=version+1,updated_at=$2 WHERE id=$1", [reservationId, at]);
        version++;
      }
    }
    return result(db, message, 'ReservationClosed', { ...keys, closure, version, observedAt: at.toISOString() });
  }

  async read(id: string) {
    return transaction(this.pool, async db => {
      const previous = await intent(db, id, true);
      if (!previous) throw notFound();
      const current = await reservation(db, id);
      return {
        reservationId: id, bookingId: previous.booking_id, roomId: previous.room_id,
        intentStatus: previous.state, version: previous.version, observedAt: (await now(db)).toISOString(),
        reservation: current ? {
          state: current.state, checkIn: current.check_in, checkOut: current.check_out,
          heldAt: current.held_at.toISOString(), expiresAt: current.expires_at.toISOString(),
          confirmedAt: current.confirmed_at?.toISOString() ?? null,
        } : null,
      };
    });
  }
}

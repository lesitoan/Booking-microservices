import { Inject, Injectable } from '@nestjs/common';
import type {
  LockedRoomContext,
  ReservationRepositoryPort,
  StoredQuoteRow,
} from '../../../application/ports/reservation-repository.port';
import type { TransactionContext } from '../../../application/ports/unit-of-work.port';
import type { Quote } from '../../../domain/catalog';
import type { ReservationIntentProps, ReservationProps } from '../../../domain/reservation';
import {
  closeExpired,
  intent,
  lockRoom,
  reservation,
} from '../../../modules/reservations/reservations.repository';
import { DATABASE, type Database } from '../../../platform/database';
import { unwrapSqlSession } from './session-context';

@Injectable()
export class PgReservationRepositoryAdapter implements ReservationRepositoryPort {
  constructor(@Inject(DATABASE) private readonly pool: Database) {}

  async findRoomsWithExpiredHolds(limit: number): Promise<string[]> {
    const { rows } = await this.pool.query<{ room_id: string }>(
      "SELECT room_id FROM reservations WHERE state='HELD' AND expires_at <= clock_timestamp() GROUP BY room_id ORDER BY min(expires_at) LIMIT $1",
      [limit],
    );
    return rows.map((row) => row.room_id);
  }

  async lockRoomContext(tx: TransactionContext, roomId: string): Promise<LockedRoomContext> {
    const locked = await lockRoom(unwrapSqlSession(tx), roomId);
    return {
      acceptingBookings: locked.property?.accepting_bookings,
      roomActive: locked.room?.active,
      roomCapacity: locked.room?.capacity ?? 0,
    };
  }

  closeExpiredHolds(tx: TransactionContext, roomId: string, at: Date): Promise<void> {
    return closeExpired(unwrapSqlSession(tx), roomId, at);
  }

  findIntent(
    tx: TransactionContext,
    reservationId: string,
    forUpdate = false,
  ): Promise<ReservationIntentProps | undefined> {
    return intent(unwrapSqlSession(tx), reservationId, forUpdate);
  }

  findReservation(
    tx: TransactionContext,
    reservationId: string,
    forUpdate = false,
  ): Promise<ReservationProps | undefined> {
    return reservation(unwrapSqlSession(tx), reservationId, forUpdate);
  }

  async findQuoteForRoom(
    tx: TransactionContext,
    quoteId: string,
    roomId: string,
  ): Promise<StoredQuoteRow | undefined> {
    const {
      rows: [row],
    } = await unwrapSqlSession(tx).query<{
      snapshot: Quote;
      owner_id: string;
      expires_at: Date;
    }>('SELECT snapshot,owner_id,expires_at FROM quotes WHERE id=$1 AND room_id=$2', [
      quoteId,
      roomId,
    ]);
    return row
      ? { snapshot: row.snapshot, ownerId: row.owner_id, expiresAt: row.expires_at }
      : undefined;
  }

  async findQuoteTotalAmount(
    tx: TransactionContext,
    quoteId: string,
  ): Promise<string | undefined> {
    const result = await unwrapSqlSession(tx).query<{ total: string }>(
      "SELECT snapshot->>'totalAmount' AS total FROM quotes WHERE id=$1",
      [quoteId],
    );
    return result.rows[0]?.total;
  }

  async hasPriorIntentForQuoteOrBooking(
    tx: TransactionContext,
    quoteId: string,
    bookingId: string,
  ): Promise<boolean> {
    const prior = await unwrapSqlSession(tx).query(
      'SELECT 1 FROM reservation_intents WHERE quote_id=$1 OR booking_id=$2 LIMIT 1',
      [quoteId, bookingId],
    );
    return Boolean(prior.rowCount);
  }

  async hasOverlappingActiveReservation(
    tx: TransactionContext,
    roomId: string,
    checkIn: string,
    checkOut: string,
  ): Promise<boolean> {
    const busy = await unwrapSqlSession(tx).query(
      "SELECT 1 FROM reservations WHERE room_id=$1 AND state IN ('HELD','CONFIRMED') AND stay && daterange($2::date,$3::date,'[)') LIMIT 1",
      [roomId, checkIn, checkOut],
    );
    return Boolean(busy.rowCount);
  }

  async insertRejectedIntent(
    tx: TransactionContext,
    record: {
      reservationId: string;
      bookingId: string;
      quoteId: string;
      roomId: string;
      at: Date;
      correlationId: string;
    },
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      "INSERT INTO reservation_intents(id,booking_id,quote_id,room_id,state,updated_at,correlation_id) VALUES ($1,$2,$3,$4,'REJECTED',$5,$6) ON CONFLICT DO NOTHING",
      [
        record.reservationId,
        record.bookingId,
        record.quoteId,
        record.roomId,
        record.at,
        record.correlationId,
      ],
    );
  }

  async tryInsertHeldReservation(
    tx: TransactionContext,
    record: {
      reservationId: string;
      bookingId: string;
      quoteId: string;
      roomId: string;
      checkIn: string;
      checkOut: string;
      at: Date;
      expiresAt: Date;
      correlationId: string;
    },
  ): Promise<'HELD' | 'OVERLAP_CONFLICT'> {
    const db = unwrapSqlSession(tx);
    await db.query(
      "INSERT INTO reservation_intents(id,booking_id,quote_id,room_id,state,updated_at,correlation_id) VALUES ($1,$2,$3,$4,'HELD',$5,$6)",
      [
        record.reservationId,
        record.bookingId,
        record.quoteId,
        record.roomId,
        record.at,
        record.correlationId,
      ],
    );
    await db.query('SAVEPOINT allocate_room');
    try {
      await db.query(
        "INSERT INTO reservations(id,room_id,check_in,check_out,state,held_at,expires_at,updated_at) VALUES ($1,$2,$3,$4,'HELD',$5,$6,$5)",
        [
          record.reservationId,
          record.roomId,
          record.checkIn,
          record.checkOut,
          record.at,
          record.expiresAt,
        ],
      );
      return 'HELD';
    } catch (error) {
      await db.query('ROLLBACK TO SAVEPOINT allocate_room');
      if ((error as { code?: string }).code !== '23P01') throw error;
      await db.query("UPDATE reservation_intents SET state='REJECTED' WHERE id=$1", [
        record.reservationId,
      ]);
      return 'OVERLAP_CONFLICT';
    } finally {
      await db.query('RELEASE SAVEPOINT allocate_room');
    }
  }

  async markConfirmed(tx: TransactionContext, reservationId: string, at: Date): Promise<void> {
    const db = unwrapSqlSession(tx);
    await db.query(
      "UPDATE reservations SET state='CONFIRMED',confirmed_at=$2,updated_at=$2 WHERE id=$1",
      [reservationId, at],
    );
    await db.query(
      "UPDATE reservation_intents SET state='CONFIRMED',version=version+1,updated_at=$2 WHERE id=$1",
      [reservationId, at],
    );
  }

  async markConfirmedCancelled(
    tx: TransactionContext,
    reservationId: string,
    at: Date,
  ): Promise<void> {
    const db = unwrapSqlSession(tx);
    await db.query("UPDATE reservations SET state='RELEASED',updated_at=$2 WHERE id=$1", [
      reservationId,
      at,
    ]);
    await db.query(
      "UPDATE reservation_intents SET state='CLOSED',version=version+1,updated_at=$2 WHERE id=$1",
      [reservationId, at],
    );
  }

  async insertClosedBeforeHoldIntent(
    tx: TransactionContext,
    record: {
      reservationId: string;
      bookingId: string;
      quoteId: string;
      roomId: string;
      at: Date;
      correlationId: string;
    },
  ): Promise<void> {
    await unwrapSqlSession(tx).query(
      "INSERT INTO reservation_intents(id,booking_id,quote_id,room_id,state,updated_at,correlation_id) VALUES ($1,$2,$3,$4,'CLOSED',$5,$6)",
      [
        record.reservationId,
        record.bookingId,
        record.quoteId,
        record.roomId,
        record.at,
        record.correlationId,
      ],
    );
  }

  async applyRelease(
    tx: TransactionContext,
    record: {
      reservationId: string;
      at: Date;
      shouldReleaseReservation: boolean;
      shouldCloseIntent: boolean;
    },
  ): Promise<void> {
    const db = unwrapSqlSession(tx);
    if (record.shouldReleaseReservation) {
      await db.query("UPDATE reservations SET state='RELEASED',updated_at=$2 WHERE id=$1", [
        record.reservationId,
        record.at,
      ]);
    }
    if (record.shouldCloseIntent) {
      await db.query(
        "UPDATE reservation_intents SET state='CLOSED',version=version+1,updated_at=$2 WHERE id=$1",
        [record.reservationId, record.at],
      );
    }
  }
}

import { ormManager } from '../../../../packages/technical/typeorm-database';
import { PropertyProfileEntity, RoomEntity, DailyPriceEntity, QuoteEntity } from './entities';
import { MoreThanOrEqual, LessThan, And } from 'typeorm';
import { Inject, Injectable } from '@nestjs/common';
import { DATABASE } from '../../../../packages/technical/database';
import { randomUUID } from 'node:crypto';
import type { Database, SqlSession } from '../../../../packages/technical/database';
import type { z } from 'zod';
import type { createRoom, updateRoom, updateProperty, roomQuote, roomSearch, adminRoomSearch } from '../../../../packages/contracts/inventory';
import { transaction, sqlCode } from '../../../../packages/technical/db';
import { ApiError } from '../../../../packages/technical/http';
import { daysBetween, quoteLifetimeSeconds, validStay, timezone, type Quote } from '../core/catalog';

type Property = {
  name: string; city: string; address: string; description: string; imageUrls: string[];
  timezone: string; acceptingBookings: boolean; version: number;
};
type Room = {
  id: string; code: string; description: string; capacity: number; basePrice: string;
  amenities: string[]; imageUrls: string[]; active: boolean; version: number;
};
type Search = z.infer<typeof roomSearch> & { includeArchived?: boolean };
const roomColumns = 'r.id,r.code,r.description,r.capacity,r.base_price::text AS "basePrice",r.amenities,r.image_urls AS "imageUrls",r.active,r.version';
const occupied = "(state='CONFIRMED' OR (state='HELD' AND expires_at > statement_timestamp()))";
const notFound = () => new ApiError(404, 'NOT_FOUND', 'Resource not found.');

function guardVersion(actual: number, expected: number): void {
  if (actual !== expected) throw new ApiError(409, 'VERSION_CONFLICT', 'Resource version has changed.');
}

function uniqueRoom(error: unknown): never {
  if (sqlCode(error) === '23505') throw new ApiError(409, 'ROOM_CODE_EXISTS', 'Room code already exists.');
  throw error;
}


const propertyView = ({ singleton: _singleton, ...row }: PropertyProfileEntity): Property => row;
export async function property(db: SqlSession, lock: '' | 'FOR SHARE' | 'FOR UPDATE' = ''): Promise<Property> {
  const query = ormManager(db).getRepository(PropertyProfileEntity).createQueryBuilder('property').where('property.singleton = :singleton', { singleton: true });
  if (lock) query.setLock(lock === 'FOR UPDATE' ? 'pessimistic_write' : 'pessimistic_read');
  const row = await query.getOne();
  if (!row) throw notFound();
  return propertyView(row);
}
export async function room(db: SqlSession, id: string, includeArchived = false, lock: '' | 'FOR SHARE' | 'FOR UPDATE' = ''): Promise<Room> {
  const query = ormManager(db).getRepository(RoomEntity).createQueryBuilder('room').where('room.id = :id', { id });
  if (!includeArchived) query.andWhere('room.active = true');
  if (lock) query.setLock(lock === 'FOR UPDATE' ? 'pessimistic_write' : 'pessimistic_read');
  const row = await query.getOne();
  if (!row) throw notFound();
  return row;
}

async function databaseTime(db: Database | SqlSession) {
  const { rows } = await db.query<{ now: Date; today: string }>(
    'SELECT observed AS now,((observed AT TIME ZONE $1)::date)::text AS today FROM (SELECT clock_timestamp() AS observed) t', [timezone],
  );
  return rows[0];
}

@Injectable()
export class Catalog {
  constructor(@Inject(DATABASE) readonly pool: Database) {}

  async listRooms(query: Search | z.infer<typeof adminRoomSearch>) {
    const { page, pageSize, includeArchived } = query;
    const checkIn = 'checkIn' in query ? query.checkIn : undefined;
    const checkOut = 'checkOut' in query ? query.checkOut : undefined;
    const count = 'guestCount' in query ? query.guestCount : undefined;
    const observed = checkIn ? await databaseTime(this.pool) : undefined;
    if (observed && checkIn && checkOut && !validStay(checkIn, checkOut, observed.today)) {
      throw new ApiError(422, 'INVALID_STAY', 'Stay dates are outside the booking window.');
    }
    const { rows } = await this.pool.query<{ items: Room[]; total: number }>(
      'WITH eligible AS MATERIALIZED (SELECT ' + roomColumns +
      ' FROM rooms r WHERE (r.active OR $1) AND ($2::integer IS NULL OR r.capacity >= $2)' +
      ' AND ($3::date IS NULL OR (SELECT accepting_bookings FROM property_profile WHERE singleton) AND NOT EXISTS (' +
      'SELECT 1 FROM reservations WHERE room_id=r.id AND ' + occupied +
      " AND stay && daterange($3::date,$4::date,'[)')))) " +
      "SELECT (SELECT count(*)::int FROM eligible) AS total, coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.code,p.id),'[]') AS items " +
      'FROM (SELECT * FROM eligible ORDER BY code,id LIMIT $5 OFFSET $6) p',
      [includeArchived ?? false, count ?? null, checkIn ?? null, checkOut ?? null, pageSize, (page - 1) * pageSize],
    );
    return {
      ...rows[0], page, pageSize, availabilityCheckedAt: observed?.now.toISOString(),
    };
  }

  async editProperty(input: z.infer<typeof updateProperty>, version: number): Promise<Property> {
    return transaction(this.pool, async db => {
      const previous = await property(db, 'FOR UPDATE');
      guardVersion(previous.version, version);
      await ormManager(db).getRepository(PropertyProfileEntity).update({ singleton: true }, { ...input, version: previous.version + 1 });
      return property(db);
    });
  }

  async addRoom(db: SqlSession, data: z.infer<typeof createRoom>): Promise<Room> {
    const id = randomUUID();
    try {
      await ormManager(db).getRepository(RoomEntity).insert({ id, ...data });
    } catch (error) {
      uniqueRoom(error);
    }
    return room(db, id);
  }

  async editRoom(id: string, input: z.infer<typeof updateRoom>, version: number): Promise<Room> {
    return transaction(this.pool, async db => {
      const previous = await room(db, id, true, 'FOR UPDATE');
      guardVersion(previous.version, version);
      try {
        await ormManager(db).getRepository(RoomEntity).update({ id }, { ...input, version: previous.version + 1 });
      } catch (error) {
        uniqueRoom(error);
      }
      return room(db, id, true);
    });
  }

  async archiveRoom(db: SqlSession, id: string, version: number): Promise<Room> {
    const previous = await room(db, id, true, 'FOR UPDATE');
    guardVersion(previous.version, version);
    const { now, today } = await databaseTime(db);
    const { rowCount } = await db.query(
      "SELECT 1 FROM reservations WHERE room_id=$1 AND ((state='HELD' AND expires_at>$2) OR (state='CONFIRMED' AND check_out>$3)) LIMIT 1",
      [id, now, today],
    );
    if (rowCount) throw new ApiError(409, 'ACTIVE_RESERVATIONS_EXIST', 'Room has an active reservation.');
    if (previous.active) await ormManager(db).getRepository(RoomEntity).update({ id }, { active: false, version: previous.version + 1 });
    return room(db, id, true);
  }

  async prices(db: Database | SqlSession, id: string, from: string, to: string) {
    const entry = await room(db, id, true);
    const rows = await ormManager(db).getRepository(DailyPriceEntity).find({
      where: { roomId: id, stayDate: And(MoreThanOrEqual(from), LessThan(to)) }, order: { stayDate: 'ASC' },
    });
    return { roomId: id, fromDate: from, toDate: to, basePrice: entry.basePrice, overrides: rows.map(row => ({ date: row.stayDate, amount: row.amount })), version: entry.version };
  }

  async changePrices(id: string, from: string, to: string, version: number, amount?: string) {
    return transaction(this.pool, async db => {
      const previous = await room(db, id, true, 'FOR UPDATE');
      guardVersion(previous.version, version);
      const result = amount
        ? await db.query(
          "INSERT INTO daily_prices(room_id,stay_date,amount) SELECT $1,d::date,$4 FROM generate_series($2::date::timestamp,($3::date-1)::timestamp,interval '1 day') d ON CONFLICT(room_id,stay_date) DO UPDATE SET amount=excluded.amount",
          [id, from, to, amount],
        )
        : await db.query('DELETE FROM daily_prices WHERE room_id=$1 AND stay_date >= $2 AND stay_date < $3', [id, from, to]);
      await db.query('UPDATE rooms SET version=version+1 WHERE id=$1', [id]);
      return { ...await this.prices(db, id, from, to), affectedDays: result.rowCount };
    });
  }

  async calendar(id: string, from: string, to: string) {
    await room(this.pool, id, true);
    const { rows } = await this.pool.query(
      'SELECT r.id AS "reservationId",i.booking_id AS "bookingId",r.check_in::text AS "checkIn",r.check_out::text AS "checkOut",r.state,r.expires_at AS "expiresAt"' +
      " FROM reservations r JOIN reservation_intents i ON i.id=r.id WHERE r.room_id=$1 AND r.stay && daterange($2::date,$3::date,'[)') ORDER BY r.check_in,r.id",
      [id, from, to],
    );
    return { roomId: id, fromDate: from, toDate: to, reservations: rows };
  }

  async quote(ownerId: string, input: z.infer<typeof roomQuote>): Promise<Quote> {
    return transaction(this.pool, async db => {
      const profile = await property(db, 'FOR SHARE');
      const { roomId, checkIn, checkOut, guestCount } = input;
      const entry = await room(db, roomId, true, 'FOR SHARE');
      const { now, today } = await databaseTime(db);
      if (!validStay(checkIn, checkOut, today)) throw new ApiError(422, 'INVALID_STAY', 'Stay dates are outside the booking window.');
      if (!profile.acceptingBookings) throw new ApiError(409, 'PROPERTY_NOT_ACCEPTING_BOOKINGS', 'Property has paused new bookings.');
      if (!entry.active) throw new ApiError(409, 'ROOM_INACTIVE', 'Room is not active.');
      if (guestCount > entry.capacity) throw new ApiError(409, 'CAPACITY_EXCEEDED', 'Room capacity would be exceeded.');
      const busy = await db.query("SELECT 1 FROM reservations WHERE room_id=$1 AND stay && daterange($2::date,$3::date,'[)') AND " + occupied + ' LIMIT 1',
        [roomId, checkIn, checkOut]);
      if (busy.rowCount) throw new ApiError(409, 'ROOM_UNAVAILABLE', 'Room is occupied during this stay.');
      const prices = await this.prices(db, roomId, checkIn, checkOut);
      const overrides = new Map(prices.overrides.map(price => [price.date, price.amount]));
      const nights = daysBetween(checkIn, checkOut);
      const nightlyPrices = Array.from({ length: nights }, (_, offset) => {
        const date = new Date(Date.parse(checkIn) + offset * 86400000).toISOString().slice(0, 10);
        return { date, amount: overrides.get(date) ?? entry.basePrice };
      });
      const totalAmount = nightlyPrices.reduce((sum, price) => sum + BigInt(price.amount), 0n).toString();
      const expiresAt = new Date(now.getTime() + quoteLifetimeSeconds * 1000).toISOString();
      const quote: Quote = {
        quoteId: randomUUID(), roomId, checkIn, checkOut, guestCount, nights, nightlyPrices, totalAmount,
        currency: 'VND', expiresAt, availabilityGuaranteed: false,
      };
      await ormManager(db).getRepository(QuoteEntity).insert({
        id: quote.quoteId, roomId, ownerId, checkIn, checkOut, guestCount, snapshot: quote, createdAt: now, expiresAt: new Date(expiresAt),
      });
      return quote;
    });
  }

  async getQuote(id: string, ownerId: string): Promise<Quote & { ownerId: string }> {
    const entry = await ormManager(this.pool).getRepository(QuoteEntity).findOneBy({ id, ownerId });
    if (!entry) throw notFound();
    const observed = await databaseTime(this.pool);
    if (entry.expiresAt <= observed.now) throw new ApiError(409, 'QUOTE_EXPIRED', 'Quote has expired.');
    return { ...entry.snapshot as Quote, ownerId };
  }
}

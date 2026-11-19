import { Inject, Injectable } from '@nestjs/common';
import { DATABASE_POOL } from '../../../../packages/technical/database.module';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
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
const propertyColumns = 'name,city,address,description,image_urls AS "imageUrls",timezone,accepting_bookings AS "acceptingBookings",version';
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

export async function property(db: Pool | PoolClient, lock: '' | 'FOR SHARE' | 'FOR UPDATE' = ''): Promise<Property> {
  const { rows } = await db.query<Property>('SELECT ' + propertyColumns + ' FROM property_profile WHERE singleton ' + lock);
  if (!rows[0]) throw new ApiError(503, 'DEPENDENCY_UNAVAILABLE', 'Property profile is missing.');
  return rows[0];
}

export async function room(db: Pool | PoolClient, id: string, includeArchived = false, lock: '' | 'FOR SHARE' | 'FOR UPDATE' = ''): Promise<Room> {
  const { rows } = await db.query<Room>(
    'SELECT ' + roomColumns + ' FROM rooms r WHERE id=$1 AND (active OR $2) ' + lock, [id, includeArchived],
  );
  if (!rows[0]) throw notFound();
  return rows[0];
}

async function databaseTime(db: Pool | PoolClient) {
  const { rows } = await db.query<{ now: Date; today: string }>(
    'SELECT observed AS now,((observed AT TIME ZONE $1)::date)::text AS today FROM (SELECT clock_timestamp() AS observed) t', [timezone],
  );
  return rows[0];
}

@Injectable()
export class Catalog {
  constructor(@Inject(DATABASE_POOL) readonly pool: Pool) {}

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
      const next = { ...previous, ...input };
      await db.query(
        'UPDATE property_profile SET name=$1,city=$2,address=$3,description=$4,image_urls=$5,accepting_bookings=$6,version=version+1 WHERE singleton',
        [next.name, next.city, next.address, next.description, JSON.stringify(next.imageUrls), next.acceptingBookings],
      );
      return property(db);
    });
  }

  async addRoom(db: PoolClient, data: z.infer<typeof createRoom>): Promise<Room> {
    const id = randomUUID();
    try {
      await db.query('INSERT INTO rooms(id,code,description,capacity,base_price,amenities,image_urls) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [id, data.code, data.description, data.capacity, data.basePrice, JSON.stringify(data.amenities), JSON.stringify(data.imageUrls)]);
    } catch (error) {
      uniqueRoom(error);
    }
    return room(db, id);
  }

  async editRoom(id: string, input: z.infer<typeof updateRoom>, version: number): Promise<Room> {
    return transaction(this.pool, async db => {
      const previous = await room(db, id, true, 'FOR UPDATE');
      guardVersion(previous.version, version);
      const next = { ...previous, ...input };
      try {
        await db.query('UPDATE rooms SET code=$1,description=$2,capacity=$3,base_price=$4,amenities=$5,image_urls=$6,version=version+1 WHERE id=$7',
          [next.code, next.description, next.capacity, next.basePrice, JSON.stringify(next.amenities), JSON.stringify(next.imageUrls), id]);
      } catch (error) {
        uniqueRoom(error);
      }
      return room(db, id, true);
    });
  }

  async archiveRoom(db: PoolClient, id: string, version: number): Promise<Room> {
    const previous = await room(db, id, true, 'FOR UPDATE');
    guardVersion(previous.version, version);
    const { now, today } = await databaseTime(db);
    const { rowCount } = await db.query(
      "SELECT 1 FROM reservations WHERE room_id=$1 AND ((state='HELD' AND expires_at>$2) OR (state='CONFIRMED' AND check_out>$3)) LIMIT 1",
      [id, now, today],
    );
    if (rowCount) throw new ApiError(409, 'ACTIVE_RESERVATIONS_EXIST', 'Room has an active reservation.');
    await db.query('UPDATE rooms SET active=false,version=version+1 WHERE id=$1 AND active', [id]);
    return room(db, id, true);
  }

  async prices(db: Pool | PoolClient, id: string, from: string, to: string) {
    const entry = await room(db, id, true);
    const { rows } = await db.query<{ date: string; amount: string }>(
      'SELECT stay_date::text AS date,amount::text AS amount FROM daily_prices WHERE room_id=$1 AND stay_date >= $2 AND stay_date < $3 ORDER BY stay_date',
      [id, from, to],
    );
    return { roomId: id, fromDate: from, toDate: to, basePrice: entry.basePrice, overrides: rows, version: entry.version };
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
      await db.query('INSERT INTO quotes(id,room_id,owner_id,check_in,check_out,guest_count,snapshot,created_at,expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [quote.quoteId, roomId, ownerId, checkIn, checkOut, guestCount, JSON.stringify(quote), now, expiresAt]);
      return quote;
    });
  }

  async getQuote(id: string, ownerId: string): Promise<Quote & { ownerId: string }> {
    const { rows } = await this.pool.query<{ snapshot: Quote; expired: boolean }>(
      'SELECT snapshot,expires_at <= clock_timestamp() AS expired FROM quotes WHERE id=$1 AND owner_id=$2', [id, ownerId],
    );
    if (!rows[0]) throw notFound();
    if (rows[0].expired) throw new ApiError(409, 'QUOTE_EXPIRED', 'Quote has expired.');
    return { ...rows[0].snapshot, ownerId };
  }
}

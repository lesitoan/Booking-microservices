import { ormManager } from '../../platform/typeorm-database';
import { QuoteEntity } from '../database/entities';

import { Inject, Injectable } from '@nestjs/common';
import { DATABASE } from '../../platform/database';
import { randomUUID } from 'node:crypto';
import type { Database } from '../../platform/database';
import type { z } from 'zod';
import type { roomQuote } from '../../contracts/inventory';
import { transaction } from '../../platform/db';
import { ApiError } from '../../platform/http';
import { daysBetween, quoteLifetimeSeconds, validStay, type Quote } from '../../domain/catalog';

import {
  CatalogRepository,
  property,
  room,
  databaseTime,
  occupied,
  notFound,
} from '../catalog/catalog.repository';
@Injectable()
export class QuotesService {
  constructor(
    @Inject(DATABASE) private readonly pool: Database,
    private readonly catalog: CatalogRepository,
  ) {}
  async quote(ownerId: string, input: z.infer<typeof roomQuote>): Promise<Quote> {
    return transaction(this.pool, async (db) => {
      const profile = await property(db, 'FOR SHARE');
      const { roomId, checkIn, checkOut, guestCount } = input;
      const entry = await room(db, roomId, true, 'FOR SHARE');
      const { now, today } = await databaseTime(db);
      if (!validStay(checkIn, checkOut, today))
        throw new ApiError(422, 'INVALID_STAY', 'Stay dates are outside the booking window.');
      if (!profile.acceptingBookings)
        throw new ApiError(
          409,
          'PROPERTY_NOT_ACCEPTING_BOOKINGS',
          'Property has paused new bookings.',
        );
      if (!entry.active) throw new ApiError(409, 'ROOM_INACTIVE', 'Room is not active.');
      if (guestCount > entry.capacity)
        throw new ApiError(409, 'CAPACITY_EXCEEDED', 'Room capacity would be exceeded.');
      const busy = await db.query(
        "SELECT 1 FROM reservations WHERE room_id=$1 AND stay && daterange($2::date,$3::date,'[)') AND " +
          occupied +
          ' LIMIT 1',
        [roomId, checkIn, checkOut],
      );
      if (busy.rowCount)
        throw new ApiError(409, 'ROOM_UNAVAILABLE', 'Room is occupied during this stay.');
      const prices = await this.catalog.prices(db, roomId, checkIn, checkOut);
      const overrides = new Map(prices.overrides.map((price) => [price.date, price.amount]));
      const nights = daysBetween(checkIn, checkOut);
      const nightlyPrices = Array.from({ length: nights }, (_, offset) => {
        const date = new Date(Date.parse(checkIn) + offset * 86400000).toISOString().slice(0, 10);
        return { date, amount: overrides.get(date) ?? entry.basePrice };
      });
      const totalAmount = nightlyPrices
        .reduce((sum, price) => sum + BigInt(price.amount), 0n)
        .toString();
      const expiresAt = new Date(now.getTime() + quoteLifetimeSeconds * 1000).toISOString();
      const quote: Quote = {
        quoteId: randomUUID(),
        roomId,
        roomCode: entry.code,
        checkIn,
        checkOut,
        guestCount,
        nights,
        nightlyPrices,
        totalAmount,
        currency: 'VND',
        expiresAt,
        availabilityGuaranteed: false,
      };
      await ormManager(db)
        .getRepository(QuoteEntity)
        .insert({
          id: quote.quoteId,
          roomId,
          ownerId,
          checkIn,
          checkOut,
          guestCount,
          snapshot: quote,
          createdAt: now,
          expiresAt: new Date(expiresAt),
        });
      return quote;
    });
  }

  async getQuote(id: string, ownerId: string): Promise<Quote & { ownerId: string }> {
    const entry = await ormManager(this.pool).getRepository(QuoteEntity).findOneBy({ id, ownerId });
    if (!entry) throw notFound();
    const observed = await databaseTime(this.pool);
    if (entry.expiresAt <= observed.now)
      throw new ApiError(409, 'QUOTE_EXPIRED', 'Quote has expired.');
    return { ...(entry.snapshot as Quote), ownerId };
  }
}

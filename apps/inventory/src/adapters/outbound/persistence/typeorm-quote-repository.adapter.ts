import { Inject, Injectable } from '@nestjs/common';
import type {
  LockedQuoteRoomContext,
  QuoteRepositoryPort,
} from '../../../application/ports/quote-repository.port';
import type { TransactionContext } from '../../../application/ports/unit-of-work.port';
import type { Quote } from '../../../domain/catalog';
import {
  CatalogRepository,
  occupied,
  property,
  room,
} from '../../../modules/catalog/catalog.repository';
import { QuoteEntity } from '../../../modules/database/entities';
import { DATABASE, type Database } from '../../../platform/database';
import { ormManager } from '../../../platform/typeorm-database';
import { unwrapSqlSession } from './session-context';

@Injectable()
export class TypeOrmQuoteRepositoryAdapter implements QuoteRepositoryPort {
  constructor(
    @Inject(DATABASE) private readonly pool: Database,
    private readonly catalog: CatalogRepository,
  ) {}

  async lockPropertyAndRoomForQuote(
    tx: TransactionContext,
    roomId: string,
  ): Promise<LockedQuoteRoomContext> {
    const db = unwrapSqlSession(tx);
    const profile = await property(db, 'FOR SHARE');
    const entry = await room(db, roomId, true, 'FOR SHARE');
    return {
      acceptingBookings: profile.acceptingBookings,
      roomCode: entry.code,
      roomBasePrice: entry.basePrice,
      roomCapacity: entry.capacity,
      roomActive: entry.active,
    };
  }

  async isRoomOccupied(
    tx: TransactionContext,
    roomId: string,
    checkIn: string,
    checkOut: string,
  ): Promise<boolean> {
    const busy = await unwrapSqlSession(tx).query(
      "SELECT 1 FROM reservations WHERE room_id=$1 AND stay && daterange($2::date,$3::date,'[)') AND " +
        occupied +
        ' LIMIT 1',
      [roomId, checkIn, checkOut],
    );
    return Boolean(busy.rowCount);
  }

  async listPriceOverrides(
    tx: TransactionContext,
    roomId: string,
    checkIn: string,
    checkOut: string,
  ): Promise<{ date: string; amount: string }[]> {
    const prices = await this.catalog.prices(unwrapSqlSession(tx), roomId, checkIn, checkOut);
    return prices.overrides;
  }

  async insertQuote(
    tx: TransactionContext,
    record: {
      id: string;
      roomId: string;
      ownerId: string;
      checkIn: string;
      checkOut: string;
      guestCount: number;
      snapshot: Quote;
      createdAt: Date;
      expiresAt: Date;
    },
  ): Promise<void> {
    await ormManager(unwrapSqlSession(tx)).getRepository(QuoteEntity).insert(record);
  }

  async findByIdAndOwner(
    id: string,
    ownerId: string,
  ): Promise<{ snapshot: Quote; expiresAt: Date } | undefined> {
    const entry = await ormManager(this.pool).getRepository(QuoteEntity).findOneBy({ id, ownerId });
    if (!entry) return undefined;
    return { snapshot: entry.snapshot as Quote, expiresAt: entry.expiresAt };
  }
}

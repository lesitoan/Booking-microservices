import { randomUUID } from 'node:crypto';
import { QuotePricingPolicy, type Quote } from '../../domain/catalog';
import { DomainError } from '../../domain/errors';
import type { QuoteRepositoryPort } from '../ports/quote-repository.port';
import type { InventoryUnitOfWorkPort } from '../ports/unit-of-work.port';

export class CreateQuoteUseCase {
  constructor(
    private readonly quotes: QuoteRepositoryPort,
    private readonly uow: InventoryUnitOfWorkPort,
  ) {}

  async execute(
    ownerId: string,
    input: { roomId: string; checkIn: string; checkOut: string; guestCount: number },
  ): Promise<Quote> {
    return this.uow.runInTransaction(async (tx) => {
      const { roomId, checkIn, checkOut, guestCount } = input;
      const context = await this.quotes.lockPropertyAndRoomForQuote(tx, roomId);
      const { now, today } = await this.uow.databaseTime(tx);
      QuotePricingPolicy.validateStayAndRoom({
        checkIn,
        checkOut,
        today,
        acceptingBookings: context.acceptingBookings,
        roomActive: context.roomActive,
        guestCount,
        roomCapacity: context.roomCapacity,
      });
      if (await this.quotes.isRoomOccupied(tx, roomId, checkIn, checkOut)) {
        throw new DomainError(409, 'ROOM_UNAVAILABLE', 'Room is occupied during this stay.');
      }
      const overrides = await this.quotes.listPriceOverrides(tx, roomId, checkIn, checkOut);
      const quote = QuotePricingPolicy.buildQuote({
        quoteId: randomUUID(),
        roomId,
        roomCode: context.roomCode,
        basePrice: context.roomBasePrice,
        checkIn,
        checkOut,
        guestCount,
        overrides,
        now,
      });
      await this.quotes.insertQuote(tx, {
        id: quote.quoteId,
        roomId,
        ownerId,
        checkIn,
        checkOut,
        guestCount,
        snapshot: quote,
        createdAt: now,
        expiresAt: new Date(quote.expiresAt),
      });
      return quote;
    });
  }
}

export class GetQuoteUseCase {
  constructor(
    private readonly quotes: QuoteRepositoryPort,
    private readonly uow: InventoryUnitOfWorkPort,
  ) {}

  async execute(id: string, ownerId: string): Promise<Quote & { ownerId: string }> {
    const entry = await this.quotes.findByIdAndOwner(id, ownerId);
    if (!entry) throw new DomainError(404, 'NOT_FOUND', 'Resource not found.');
    const observed = await this.uow.databaseTime();
    QuotePricingPolicy.assertNotExpired(entry.expiresAt, observed.now);
    return { ...entry.snapshot, ownerId };
  }
}

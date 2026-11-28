import type { Quote } from '../../domain/catalog';
import type { TransactionContext } from './unit-of-work.port';

export const QUOTE_REPOSITORY_PORT = Symbol('QUOTE_REPOSITORY_PORT');

export type LockedQuoteRoomContext = {
  acceptingBookings: boolean;
  roomCode: string;
  roomBasePrice: string;
  roomCapacity: number;
  roomActive: boolean;
};

export interface QuoteRepositoryPort {
  lockPropertyAndRoomForQuote(
    tx: TransactionContext,
    roomId: string,
  ): Promise<LockedQuoteRoomContext>;
  isRoomOccupied(
    tx: TransactionContext,
    roomId: string,
    checkIn: string,
    checkOut: string,
  ): Promise<boolean>;
  listPriceOverrides(
    tx: TransactionContext,
    roomId: string,
    checkIn: string,
    checkOut: string,
  ): Promise<{ date: string; amount: string }[]>;
  insertQuote(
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
  ): Promise<void>;
  findByIdAndOwner(
    id: string,
    ownerId: string,
  ): Promise<{ snapshot: Quote; expiresAt: Date } | undefined>;
}

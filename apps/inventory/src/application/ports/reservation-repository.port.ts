import type { Quote } from '../../domain/catalog';
import type { ReservationIntentProps, ReservationProps } from '../../domain/reservation';
import type { TransactionContext } from './unit-of-work.port';

export const RESERVATION_REPOSITORY_PORT = Symbol('RESERVATION_REPOSITORY_PORT');

export type LockedRoomContext = {
  acceptingBookings: boolean | undefined;
  roomActive: boolean | undefined;
  roomCapacity: number;
};

export type StoredQuoteRow = {
  snapshot: Quote;
  ownerId: string;
  expiresAt: Date;
};

export interface ReservationRepositoryPort {
  findRoomsWithExpiredHolds(limit: number): Promise<string[]>;
  lockRoomContext(tx: TransactionContext, roomId: string): Promise<LockedRoomContext>;
  closeExpiredHolds(tx: TransactionContext, roomId: string, at: Date): Promise<void>;
  findIntent(
    tx: TransactionContext,
    reservationId: string,
    forUpdate?: boolean,
  ): Promise<ReservationIntentProps | undefined>;
  findReservation(
    tx: TransactionContext,
    reservationId: string,
    forUpdate?: boolean,
  ): Promise<ReservationProps | undefined>;
  findQuoteForRoom(
    tx: TransactionContext,
    quoteId: string,
    roomId: string,
  ): Promise<StoredQuoteRow | undefined>;
  findQuoteTotalAmount(tx: TransactionContext, quoteId: string): Promise<string | undefined>;
  hasPriorIntentForQuoteOrBooking(
    tx: TransactionContext,
    quoteId: string,
    bookingId: string,
  ): Promise<boolean>;
  hasOverlappingActiveReservation(
    tx: TransactionContext,
    roomId: string,
    checkIn: string,
    checkOut: string,
  ): Promise<boolean>;
  insertRejectedIntent(
    tx: TransactionContext,
    record: {
      reservationId: string;
      bookingId: string;
      quoteId: string;
      roomId: string;
      at: Date;
      correlationId: string;
    },
  ): Promise<void>;
  tryInsertHeldReservation(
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
  ): Promise<'HELD' | 'OVERLAP_CONFLICT'>;
  markConfirmed(tx: TransactionContext, reservationId: string, at: Date): Promise<void>;
  markConfirmedCancelled(tx: TransactionContext, reservationId: string, at: Date): Promise<void>;
  insertClosedBeforeHoldIntent(
    tx: TransactionContext,
    record: {
      reservationId: string;
      bookingId: string;
      quoteId: string;
      roomId: string;
      at: Date;
      correlationId: string;
    },
  ): Promise<void>;
  applyRelease(
    tx: TransactionContext,
    record: {
      reservationId: string;
      at: Date;
      shouldReleaseReservation: boolean;
      shouldCloseIntent: boolean;
    },
  ): Promise<void>;
}

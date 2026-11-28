import type { BookingProps, BookingState, QuoteSnapshot } from '../../domain/booking';
import type { SagaProps } from '../../domain/booking-saga';
import type { TransactionContext } from './unit-of-work.port';

export const BOOKING_REPOSITORY_PORT = Symbol('BOOKING_REPOSITORY_PORT');

export type AccountGateResult = {
  version: number;
  blocked: boolean;
  blockingBookingId: string | null;
  blockingState: string | null;
};

export type StayAdminView =
  | 'ARRIVING_TODAY'
  | 'IN_HOUSE'
  | 'DEPARTING_TODAY'
  | 'CANCELLATION_REQUESTS';

export type CalendarStayStatus = {
  bookingId: string;
  status: 'UPCOMING' | 'DUE' | 'IN_HOUSE' | 'CHECKED_OUT';
};

export interface BookingRepositoryPort {
  assertOwnerCanBook(tx: TransactionContext, ownerId: string): Promise<void>;
  setOwnerGate(
    tx: TransactionContext,
    ownerId: string,
    version: number,
    blocked: boolean,
  ): Promise<AccountGateResult>;
  insertPendingHold(
    tx: TransactionContext,
    record: {
      id: string;
      ownerId: string;
      quoteId: string;
      reservationId: string;
      roomId: string;
      attemptId: string;
      snapshot: QuoteSnapshot;
      scheduledCheckInAt: Date;
      scheduledCheckOutAt: Date;
    },
  ): Promise<boolean>;
  findById(id: string, tx?: TransactionContext, forUpdate?: boolean): Promise<BookingProps>;
  saveBookingAndSaga(tx: TransactionContext, booking: BookingProps, saga: SagaProps): Promise<void>;
  listByOwner(
    ownerId: string,
    query: { state?: BookingState; page: number; pageSize: number },
  ): Promise<{ items: BookingProps[]; total: number }>;
  listAdminStays(
    tx: TransactionContext,
    query: { view: StayAdminView; page: number; pageSize: number },
  ): Promise<{ items: BookingProps[]; total: number }>;
  readCalendarStatuses(bookingIds: string[]): Promise<CalendarStayStatus[]>;
  recordFrontDeskOperation(
    tx: TransactionContext,
    bookingId: string,
    operation: 'CHECK_IN' | 'CHECK_OUT',
    at: Date,
  ): Promise<void>;
  recordAudit(
    tx: TransactionContext,
    entry: {
      actorId: string;
      sagaId: string;
      operation: string;
      reason: string;
      result: string;
    },
  ): Promise<void>;
}

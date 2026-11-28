import type { QuoteSnapshot } from '../../domain/booking';

export const INVENTORY_PORT = Symbol('INVENTORY_PORT');

export interface ReservationReadView {
  reservationId: string;
  bookingId: string;
  roomId: string;
  intentStatus: string;
  version: number;
  observedAt: string;
  reservation: { state: string; confirmedAt: string | null } | null;
}

export interface InventoryPort {
  getQuote(quoteId: string, ownerId: string, correlationId: string): Promise<QuoteSnapshot>;
  getReservationStatus(reservationId: string, correlationId: string): Promise<ReservationReadView>;
}

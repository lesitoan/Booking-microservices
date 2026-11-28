import { Injectable } from '@nestjs/common';
import type {
  InventoryPort,
  ReservationReadView,
} from '../../../application/ports/inventory.port';
import type { QuoteSnapshot } from '../../../domain/booking';
import { Participants } from '../../../modules/participants/participants.service';

@Injectable()
export class InventoryHttpAdapter implements InventoryPort {
  constructor(private readonly participants: Participants) {}

  getQuote(quoteId: string, ownerId: string, correlationId: string): Promise<QuoteSnapshot> {
    return this.participants.quote(quoteId, ownerId, correlationId);
  }

  getReservationStatus(
    reservationId: string,
    correlationId: string,
  ): Promise<ReservationReadView> {
    return this.participants.reservation(reservationId, correlationId);
  }
}

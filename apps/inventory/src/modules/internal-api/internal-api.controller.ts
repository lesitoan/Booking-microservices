import { Controller, Get, Param, Headers } from '@nestjs/common';
import { BookingScope, ContractPipe } from '../../platform/nest-http';
import { uuid } from '../../contracts/http';
import { QuotesService } from '../quotes/quotes.service';
import { ReservationsService } from '../reservations/reservations.service';

@Controller('internal/v1/inventory')
export class InventoryInternalController {
  constructor(
    private readonly quotes: QuotesService,
    private readonly reservations: ReservationsService,
  ) {}
  @Get('reservations/:id')
  @BookingScope('inventory', 'reservation:read')
  reservation(@Param('id', new ContractPipe(uuid)) id: string) {
    return this.reservations.read(id);
  }
  @Get('quotes/:id')
  @BookingScope('inventory', 'quote:read')
  quote(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Headers('x-booking-actor') owner: string,
  ) {
    return this.quotes.getQuote(id, new ContractPipe(uuid).transform(owner));
  }
}

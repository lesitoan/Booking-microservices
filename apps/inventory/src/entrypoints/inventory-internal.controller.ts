import { Controller, Get, Param, Headers } from '@nestjs/common';
import { BookingScope, ContractPipe } from '../../../../packages/technical/nest-http';
import { uuid } from '../../../../packages/contracts/http';
import { CatalogService } from '../application/catalog.service';

@Controller('internal/v1/inventory')
export class InventoryInternalController {
  constructor(private readonly catalog: CatalogService) {}
  @Get('reservations/:id')
  @BookingScope('inventory', 'reservation:read')
  reservation(@Param('id', new ContractPipe(uuid)) id: string) {
    return this.catalog.reservation(id);
  }
  @Get('quotes/:id')
  @BookingScope('inventory', 'quote:read')
  quote(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Headers('x-booking-actor') owner: string,
  ) {
    return this.catalog.getQuote(id, new ContractPipe(uuid).transform(owner));
  }
}

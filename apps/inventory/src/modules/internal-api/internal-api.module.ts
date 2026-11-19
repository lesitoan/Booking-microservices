import { Module } from '@nestjs/common';
import { QuotesModule } from '../quotes/quotes.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { InventoryInternalController } from './internal-api.controller';
@Module({ imports: [QuotesModule, ReservationsModule], controllers: [InventoryInternalController] })
export class InternalApiModule {}

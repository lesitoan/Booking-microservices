import { BookingRuntime } from './bootstrap/booking-runtime.service';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../../packages/technical/database.module';
import {
  HealthController,
  HttpModule,
  SERVICE_RUNTIME,
} from '../../../packages/technical/nest-http';
import { Bookings } from './data/bookings';
import { Participants } from './data/participants';
import { SagaRepository } from './data/sagas';
import { BookingsService } from './application/bookings.service';
import { SagaOperationsService } from './application/saga-operations.service';
import { BookingsController } from './entrypoints/bookings.controller';
import { SagaOperationsController } from './entrypoints/saga-operations.controller';

@Module({
  imports: [HttpModule, DatabaseModule.forService('booking')],
  controllers: [BookingsController, SagaOperationsController, HealthController],
  providers: [
    Bookings,
    Participants,
    SagaRepository,
    BookingsService,
    SagaOperationsService,
    BookingRuntime,
    { provide: SERVICE_RUNTIME, useExisting: BookingRuntime },
  ],
})
export class BookingModule {}

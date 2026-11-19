import { BookingRuntime } from './bootstrap/booking-runtime.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DATABASE } from '../../../packages/technical/database';
import { TypeOrmDatabase, typeOrmOptions } from '../../../packages/technical/typeorm-database';
import { bookingEntities } from './data/entities';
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
  imports: [HttpModule, TypeOrmModule.forRootAsync({ useFactory: () => ({ ...typeOrmOptions('booking'), entities: bookingEntities }) })],
  controllers: [BookingsController, SagaOperationsController, HealthController],
  providers: [
    TypeOrmDatabase,
    { provide: DATABASE, useExisting: TypeOrmDatabase },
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

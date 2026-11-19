import { Module } from '@nestjs/common';
import { HttpModule, HealthController, SERVICE_RUNTIME } from './platform/nest-http';
import { DatabaseModule } from './modules/database/database.module';
import { WorkflowModule } from './modules/workflow/workflow.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { SagasModule } from './modules/sagas/sagas.module';
import { BookingRuntime } from './modules/health/runtime.service';
@Module({
  imports: [HttpModule, DatabaseModule, WorkflowModule, BookingsModule, SagasModule],
  controllers: [HealthController],
  providers: [BookingRuntime, { provide: SERVICE_RUNTIME, useExisting: BookingRuntime }],
})
export class BookingModule {}

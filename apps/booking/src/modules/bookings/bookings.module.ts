import { Module } from '@nestjs/common';
import { WorkflowModule } from '../workflow/workflow.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { AdminStayController } from './admin-stay.controller';
import { StayOperationsService } from './stay-operations.service';
@Module({
  imports: [WorkflowModule],
  controllers: [BookingsController, AdminStayController],
  providers: [BookingsService, StayOperationsService],
})
export class BookingsModule {}

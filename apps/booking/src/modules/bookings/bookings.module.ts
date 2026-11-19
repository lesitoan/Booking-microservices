import { Module } from '@nestjs/common';
import { WorkflowModule } from '../workflow/workflow.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
@Module({
  imports: [WorkflowModule],
  controllers: [BookingsController],
  providers: [BookingsService],
})
export class BookingsModule {}

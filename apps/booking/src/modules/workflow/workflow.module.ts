import { Module } from '@nestjs/common';
import { ParticipantsModule } from '../participants/participants.module';
import { BookingWorkflowService } from './booking-workflow.service';

@Module({
  imports: [ParticipantsModule],
  providers: [BookingWorkflowService],
  exports: [BookingWorkflowService],
})
export class WorkflowModule {}

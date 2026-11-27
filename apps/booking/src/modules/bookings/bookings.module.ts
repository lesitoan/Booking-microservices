import { Module } from '@nestjs/common';
import { WorkflowModule } from '../workflow/workflow.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { AdminStayController } from './admin-stay.controller';
import { StayOperationsService } from './stay-operations.service';
import { AccountGateController, IdentityGateGuard } from './account-gate.controller';
@Module({
  imports: [WorkflowModule],
  controllers: [BookingsController, AdminStayController, AccountGateController],
  providers: [BookingsService, StayOperationsService, IdentityGateGuard],
})
export class BookingsModule {}

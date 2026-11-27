import { Module } from '@nestjs/common';
import { WorkflowModule } from '../workflow/workflow.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { AdminStayController } from './admin-stay.controller';
import { StayOperationsService } from './stay-operations.service';
import { AccountGateController, IdentityGateGuard } from './account-gate.controller';
import { AdminRevenueController } from './admin-revenue.controller';
import { RevenueService } from './revenue.service';
@Module({
  imports: [WorkflowModule],
  controllers: [BookingsController, AdminStayController, AccountGateController, AdminRevenueController],
  providers: [BookingsService, StayOperationsService, IdentityGateGuard, RevenueService],
})
export class BookingsModule {}

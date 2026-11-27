import { Body, Controller, Injectable, Param, Put, UseGuards, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { z } from 'zod';
import { accountGateChange } from '../../contracts/booking';
import { uuid } from '../../contracts/http';
import { requireIdentityGate } from '../../platform/auth';
import { transaction } from '../../platform/db';
import { ContractPipe } from '../../platform/nest-http';
import { setOwnerGate } from '../workflow/account-booking-gate';
import { BookingWorkflowService } from '../workflow/booking-workflow.service';

@Injectable()
export class IdentityGateGuard implements CanActivate {
  async canActivate(context: ExecutionContext) {
    await requireIdentityGate(context.switchToHttp().getRequest());
    return true;
  }
}

@Controller('internal/v1/booking/account-gates')
@UseGuards(IdentityGateGuard)
export class AccountGateController {
  constructor(private readonly workflow: BookingWorkflowService) {}

  @Put(':id')
  update(
    @Param('id', new ContractPipe(uuid)) ownerId: string,
    @Body(new ContractPipe(accountGateChange)) input: z.infer<typeof accountGateChange>,
  ) {
    return transaction(this.workflow.pool, (db) => setOwnerGate(db, ownerId, input.version, input.blocked));
  }
}

import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Injectable,
  Param,
  Post,
  Res,
  UseGuards,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import { uuid } from '../../../../packages/contracts/http';
import { ApiError } from '../../../../packages/technical/http';
import { ContractPipe } from '../../../../packages/technical/nest-http';
import type { ProviderSetup } from '../data/provider';
import { PAYMENT_PROVIDER } from '../payment.tokens';
import { fixture, TestPaymentsService } from '../application/test-payments.service';

@Injectable()
export class TestPaymentGuard implements CanActivate {
  constructor(@Inject(PAYMENT_PROVIDER) private readonly provider: ProviderSetup) {}
  canActivate(context: ExecutionContext): boolean {
    if (!this.provider.authenticates(context.switchToHttp().getRequest().get('Authorization'))) {
      throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid test credential.');
    }
    return true;
  }
}

@Controller('test/v1/payment')
@UseGuards(TestPaymentGuard)
export class TestPaymentController {
  constructor(private readonly payments: TestPaymentsService) {}
  @Post('transactions')
  store(@Body(new ContractPipe(fixture)) input: z.infer<typeof fixture>) {
    return this.payments.store(input);
  }
  @Post('attempts/:id/decline')
  @HttpCode(202)
  decline(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.payments.decline(id, response.locals.correlationId);
  }
}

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
import { uuid } from '../../contracts/http';
import { ApiError } from '../../platform/http';
import { ContractPipe } from '../../platform/nest-http';
import type { ProviderSetup } from '../providers/sepay-provider';
import { PAYMENT_PROVIDER } from '../providers/provider.tokens';
import { fixture, TestPaymentsService } from './test-payments.service';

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

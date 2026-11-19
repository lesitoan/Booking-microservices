import { Body, Controller, Get, Headers, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { uuid } from '../../../../packages/contracts/http';
import type { Actor } from '../../../../packages/technical/auth';
import {
  BookingScope,
  ContractPipe,
  CurrentActor,
  PlainResponse,
  UserAccess,
} from '../../../../packages/technical/nest-http';
import { PaymentService } from '../application/payment.service';

@Controller()
export class PaymentController {
  constructor(private readonly payments: PaymentService) {}
  @Get('api/v1/payments/:id')
  @UserAccess()
  attempt(@CurrentActor() user: Actor, @Param('id', new ContractPipe(uuid)) id: string) {
    return this.payments.attempt(id, user.role === 'CUSTOMER' ? user.id : undefined);
  }
  @Get('internal/v1/payment/attempts/:id')
  @BookingScope('payment', 'payment:read')
  internalAttempt(@Param('id', new ContractPipe(uuid)) id: string) {
    return this.payments.attempt(id, undefined, true);
  }
  @Post('webhooks/sepay')
  @PlainResponse()
  async webhook(
    @Body() body: unknown,
    @Headers('authorization') authorization: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const result = await this.payments.webhook(body, authorization, response.locals.correlationId);
    response.status(result.status).json({ success: result.success });
  }
}

import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import { uuid } from '../../contracts/http';
import { emptyBody } from '../../contracts/identity';
import { sendIdempotent, type MutationContext } from '../../platform/idempotency';
import {
  BookingScope,
  ContractPipe,
  Mutation,
  UserAccess,
} from '../../platform/nest-http';
import { PaymentOperationsService } from './payment-operations.service';

@Controller()
export class PaymentOperationsController {
  constructor(private readonly operations: PaymentOperationsService) {}
  @Post('api/v1/payments/:id/check')
  @UserAccess('CUSTOMER')
  async check(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(emptyBody)) _input: z.infer<typeof emptyBody>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.operations.check(id, context));
  }
  @Get('internal/v1/payment/receipts/:id')
  @BookingScope('payment', 'receipt:read')
  receipt(@Param('id', new ContractPipe(uuid)) id: string) {
    return this.operations.internalReceipt(id);
  }
}

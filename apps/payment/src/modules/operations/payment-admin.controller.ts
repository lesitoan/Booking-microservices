import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import { uuid } from '../../contracts/http';
import { sendIdempotent, type MutationContext } from '../../platform/idempotency';
import { ContractPipe, Mutation, Page, UserAccess } from '../../platform/nest-http';
import { PaymentOperationsService } from './payment-operations.service';
import { paymentSearch, reasonBody, reconcileBody } from './payment.dto';

@Controller('api/v1/admin/payments')
@UserAccess('ADMIN')
export class PaymentAdminController {
  constructor(private readonly operations: PaymentOperationsService) {}
  @Get('reviews')
  async reviews(@Query(new ContractPipe(paymentSearch)) query: z.infer<typeof paymentSearch>) {
    const { items, page, pageSize, total } = await this.operations.reviews(query);
    return new Page(items, { page, pageSize, total });
  }
  @Get('receipts/:id')
  receipt(@Param('id', new ContractPipe(uuid)) id: string) {
    return this.operations.receipt(id);
  }
  @Get('refunds')
  async refunds(@Query(new ContractPipe(paymentSearch)) query: z.infer<typeof paymentSearch>) {
    const { items, page, pageSize, total } = await this.operations.refunds(query);
    return new Page(items, { page, pageSize, total });
  }
  @Get('refunds/:id')
  refund(@Param('id', new ContractPipe(uuid)) id: string) {
    return this.operations.refund(id);
  }
  @Post('reconcile')
  async reconcile(
    @Body(new ContractPipe(reconcileBody)) input: z.infer<typeof reconcileBody>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.operations.reconcile(input, context));
  }
  @Post('receipts/:id/refund')
  async refundReceipt(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(reasonBody)) input: z.infer<typeof reasonBody>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.operations.refundReceipt(id, input, context));
  }
  @Post('refunds/:id/retry')
  async retryRefund(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(reasonBody)) input: z.infer<typeof reasonBody>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.operations.retryRefund(id, input, context));
  }
}

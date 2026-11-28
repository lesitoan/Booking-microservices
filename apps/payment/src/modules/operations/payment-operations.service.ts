import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { ManagePaymentOperationsUseCase } from '../../application/use-cases/manage-payment-operations.use-case';
import type { MutationContext } from '../../platform/idempotency';
import { PaymentQueries } from './payment-queries.repository';
import type { paymentSearch, reasonBody, reconcileBody } from './payment.dto';

@Injectable()
export class PaymentOperationsService {
  constructor(
    private readonly operations: ManagePaymentOperationsUseCase,
    private readonly queries: PaymentQueries,
  ) {}

  check(resource: string, context: MutationContext) {
    return this.operations.checkPayment(resource, context);
  }

  reviews(query: z.infer<typeof paymentSearch>) {
    return this.queries.reviews(query);
  }

  receipt(id: string) {
    return this.queries.receipt(id);
  }

  internalReceipt(id: string) {
    return this.queries.internalReceipt(id);
  }

  refunds(query: z.infer<typeof paymentSearch>) {
    return this.queries.refunds(query);
  }

  refund(id: string) {
    return this.queries.refund(id);
  }

  reconcile(input: z.infer<typeof reconcileBody>, context: MutationContext) {
    return this.operations.reconcile(input, context);
  }

  refundReceipt(id: string, input: z.infer<typeof reasonBody>, context: MutationContext) {
    return this.operations.adminRefundReceipt(id, input, context);
  }

  retryRefund(id: string, input: z.infer<typeof reasonBody>, context: MutationContext) {
    return this.operations.retryRefund(id, input, context);
  }
}

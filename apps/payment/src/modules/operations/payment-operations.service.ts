import { Inject, Injectable } from '@nestjs/common';
import type { Database, SqlSession } from '../../platform/database';
import type { z } from 'zod';
import { DATABASE } from '../../platform/database';
import { transaction } from '../../platform/db';
import { ApiError } from '../../platform/http';
import { idempotent, type MutationContext } from '../../platform/idempotency';
import { adminRefund, retryRefund } from '../refunds/refunds.worker';
import { schedule } from '../reconciliation/reconciliation.worker';
import { PaymentQueries } from './payment-queries.repository';
import type { paymentSearch, reasonBody, reconcileBody } from './payment.dto';
import { PAYMENT_PROVIDER_API, type PaymentProviderApi } from '../providers/provider.tokens';

@Injectable()
export class PaymentOperationsService {
  constructor(
    @Inject(DATABASE) private readonly pool: Database,
    @Inject(PAYMENT_PROVIDER_API) private readonly providerApi: PaymentProviderApi | null,
    private readonly queries: PaymentQueries,
  ) {}
  private requireAdapter(): void {
    if (!this.providerApi)
      throw new ApiError(503, 'DEPENDENCY_UNAVAILABLE', 'The payment adapter is disabled.');
  }
  check(resource: string, context: MutationContext) {
    this.requireAdapter();
    return transaction(this.pool, (db) =>
      idempotent(
        db,
        {
          ...context,
          operation: 'checkPayment',
          resource,
        },
        {},
        async () => ({
          status: 202,
          data: await schedule(db, { attemptId: resource, customerId: context.actorId }),
        }),
      ),
    );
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
    return this.mutate('reconcile', undefined, input, context, async (db) => {
      const job = await schedule(db, input);
      return { resourceId: job.jobId, data: job };
    });
  }
  refundReceipt(id: string, input: z.infer<typeof reasonBody>, context: MutationContext) {
    return this.mutate('refundReceipt', id, input, context, async (db) => {
      const refundId = await adminRefund(db, id);
      return { resourceId: refundId, data: { refundId, state: 'INTENT_STORED' } };
    });
  }
  retryRefund(id: string, input: z.infer<typeof reasonBody>, context: MutationContext) {
    return this.mutate('retryRefund', id, input, context, async (db) => {
      const state = await retryRefund(db, id);
      return { resourceId: id, data: { refundId: id, state } };
    });
  }
  private mutate<T extends { reason: string }>(
    operation: string,
    resource: string | undefined,
    input: T,
    context: MutationContext,
    work: (db: SqlSession) => Promise<{ resourceId: string; data: unknown }>,
  ) {
    this.requireAdapter();
    return transaction(this.pool, (db) =>
      idempotent(
        db,
        {
          ...context,
          operation,
          resource,
        },
        input,
        async () => {
          const { resourceId, data } = await work(db);
          await db.query(
            "INSERT INTO payment_audit(actor_id,operation,resource_id,reason,result) VALUES ($1,$2,$3,$4,'ACCEPTED')",
            [context.actorId, operation, resourceId, input.reason],
          );
          return { status: 202, data };
        },
      ),
    );
  }
}

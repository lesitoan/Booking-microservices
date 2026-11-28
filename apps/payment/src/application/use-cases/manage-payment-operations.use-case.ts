import { randomUUID } from 'node:crypto';
import { DomainError } from '../../domain/errors';
import { RefundPolicy } from '../../domain/refund-policy';
import type { PaymentCommandRepositoryPort } from '../ports/payment-command.port';
import type { PaymentProviderApiPort } from '../ports/payment-provider.port';
import type {
  IdempotentMutationScope,
  PaymentUnitOfWorkPort,
  TransactionContext,
} from '../ports/unit-of-work.port';

type ActorMutationContext = Omit<IdempotentMutationScope, 'operation' | 'resource'>;

export class ManagePaymentOperationsUseCase {
  constructor(
    private readonly repository: PaymentCommandRepositoryPort,
    private readonly providerApi: PaymentProviderApiPort | null,
    private readonly uow: PaymentUnitOfWorkPort,
  ) {}

  private assertAdapterEnabled(): void {
    if (!this.providerApi) {
      throw new DomainError(503, 'DEPENDENCY_UNAVAILABLE', 'The payment adapter is disabled.');
    }
  }

  checkPayment(attemptId: string, context: ActorMutationContext) {
    this.assertAdapterEnabled();
    return this.uow.runIdempotent(
      { ...context, operation: 'checkPayment', resource: attemptId },
      {},
      async (tx) => ({
        status: 202,
        data: await this.repository.scheduleReconciliation(tx, {
          attemptId,
          customerId: context.actorId,
        }),
      }),
    );
  }

  reconcile(
    input: { attemptId?: string; receiptId?: string; reason: string },
    context: ActorMutationContext,
  ) {
    return this.mutateWithAudit('reconcile', undefined, input, context, async (tx) => {
      const job = await this.repository.scheduleReconciliation(tx, input);
      return { resourceId: job.jobId, data: job };
    });
  }

  adminRefundReceipt(
    receiptId: string,
    input: { reason: string },
    context: ActorMutationContext,
  ) {
    return this.mutateWithAudit('refundReceipt', receiptId, input, context, async (tx) => {
      const receipt = await this.repository.lockRefundableReceipt(tx, receiptId);
      RefundPolicy.assertAdminRefundable(receipt);
      const existing = await this.repository.findExistingRefundForReceipt(tx, receipt.id);
      RefundPolicy.resolveExistingRefund(existing, 'admin-refund:' + receiptId, false);
      const refundId = randomUUID();
      await this.repository.insertRefundIntent(tx, {
        id: refundId,
        receiptId: receipt.id,
        bookingId: receipt.booking_id,
        sagaId: null,
        compensationKey: 'admin-refund:' + receiptId,
        amount: receipt.amount,
      });
      return { resourceId: refundId, data: { refundId, state: 'INTENT_STORED' } };
    });
  }

  retryRefund(refundId: string, input: { reason: string }, context: ActorMutationContext) {
    return this.mutateWithAudit('retryRefund', refundId, input, context, async (tx) => {
      const state = await this.repository.lockRefundState(tx, refundId);
      if (!state) throw new DomainError(404, 'NOT_FOUND', 'Refund not found.');
      RefundPolicy.assertRetryable(state);
      await this.repository.scheduleImmediateRefundRetry(tx, refundId);
      return { resourceId: refundId, data: { refundId, state } };
    });
  }

  private mutateWithAudit<T extends { reason: string }>(
    operation: string,
    resource: string | undefined,
    input: T,
    context: ActorMutationContext,
    work: (tx: TransactionContext) => Promise<{ resourceId: string; data: unknown }>,
  ) {
    this.assertAdapterEnabled();
    return this.uow.runIdempotent(
      { ...context, operation, resource },
      input,
      async (tx) => {
        const { resourceId, data } = await work(tx);
        await this.repository.recordAudit(tx, {
          actorId: context.actorId,
          operation,
          resourceId,
          reason: input.reason,
        });
        return { status: 202, data };
      },
    );
  }
}

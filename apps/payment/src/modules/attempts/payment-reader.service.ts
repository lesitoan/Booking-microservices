import { Injectable } from '@nestjs/common';
import { ApiError } from '../../platform/http';
import { PaymentDatabase } from '../database/payment-database';
import type { ProviderSetup } from '../providers/sepay-provider';

@Injectable()
export class PaymentReader {
  constructor(private readonly database: PaymentDatabase) {}
  async attempt(id: string, provider: ProviderSetup, owner?: string, internal = false) {
    return this.database.client.$transaction(
      async (tx) => {
        const attempt = await tx.paymentAttempt.findUnique({ where: { id } });
        if (!attempt || (owner && attempt.ownerId !== owner))
          throw new ApiError(404, 'NOT_FOUND', 'Payment attempt not found.');
        const intent = await tx.paymentAttemptIntent.findUniqueOrThrow({ where: { id } });
        const [allocation, receipts] = await Promise.all([
          tx.receiptAllocation.findUnique({ where: { attemptId: id } }),
          tx.receipt.findMany({ where: { attemptId: id }, select: { id: true } }),
        ]);
        const receiptIds = receipts.map((r) => r.id);
        const [reviews, refunds] = await Promise.all([
          tx.paymentReview.findMany({
            where: { receiptId: { in: receiptIds }, state: 'OPEN' },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { id: true, reason: true },
          }),
          tx.paymentRefund.findMany({
            where: { receiptId: { in: receiptIds } },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          }),
        ]);
        const canPay =
          !intent.instructionsClosed &&
          ['AWAITING_TRANSFER', 'REVIEW_REQUIRED'].includes(attempt.state) &&
          attempt.deadline.getTime() > Date.now();
        return {
          environment: provider.mode,
          attemptId: id,
          bookingId: intent.bookingId,
          state: attempt.state,
          amount: attempt.amount.toString(),
          currency: 'VND',
          deadline: attempt.deadline.toISOString(),
          instructionsClosed: intent.instructionsClosed,
          updatedAt: attempt.updatedAt,
          instruction:
            !internal && canPay
              ? provider.instruction(attempt.amount.toString(), attempt.code, attempt.deadline)
              : null,
          financialSummary: {
            allocationId: allocation?.id ?? null,
            reviews: reviews.map((r) => ({ reviewId: r.id, reason: r.reason })),
            refunds: refunds.map((r) => ({
              refundId: r.id,
              receiptId: r.receiptId,
              state: r.state,
              amount: r.amount.toString(),
              updatedAt: r.updatedAt,
            })),
          },
          ...(internal ? { receiptId: allocation?.receiptId ?? null } : {}),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}

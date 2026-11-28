import { Injectable } from '@nestjs/common';
import { PaymentAttemptPolicy } from '../../domain/payment';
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
          tx.receipt.findMany({
            where: { attemptId: id },
            orderBy: [{ bankTransactionAt: 'desc' }, { id: 'desc' }],
            select: { id: true, amount: true, bankTransactionAt: true, disposition: true },
          }),
        ]);
        const receiptIds = receipts.map((r) => r.id);
        const [reviews, refunds] = await Promise.all([
          tx.paymentReview.findMany({
            where: { receiptId: { in: receiptIds }, ...(internal ? { state: 'OPEN' } : {}) },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { id: true, receiptId: true, reason: true, state: true },
          }),
          tx.paymentRefund.findMany({
            where: { receiptId: { in: receiptIds } },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          }),
        ]);
        const refundSummaries = refunds.map((refund) => ({
          refundId: refund.id,
          receiptId: refund.receiptId,
          state: refund.state,
          amount: refund.amount.toString(),
          updatedAt: refund.updatedAt,
        }));
        const reviewsByReceipt = new Map<
          string,
          { reviewId: string; reason: string; state: string }[]
        >();
        for (const review of reviews) {
          const entry = { reviewId: review.id, reason: review.reason, state: review.state };
          const receiptReviews = reviewsByReceipt.get(review.receiptId);
          if (receiptReviews) receiptReviews.push(entry);
          else reviewsByReceipt.set(review.receiptId, [entry]);
        }
        const refundsByReceipt = new Map(refundSummaries.map((refund) => [refund.receiptId, refund]));
        const transactions = internal
          ? undefined
          : receipts.flatMap((receipt) => {
              const receiptReviews = reviewsByReceipt.get(receipt.id) ?? [];
              const refund = refundsByReceipt.get(receipt.id) ?? null;
              if (!receiptReviews.length && !refund && receipt.disposition !== 'LATE_PAYMENT')
                return [];
              return [{
                receiptId: receipt.id,
                amount: receipt.amount.toString(),
                bankTransactionAt: receipt.bankTransactionAt,
                disposition: receipt.disposition,
                reviews: receiptReviews,
                refund,
              }];
            });
        const canPay = PaymentAttemptPolicy.canDisplayInstructions({
          instructionsClosed: intent.instructionsClosed,
          state: attempt.state,
          deadline: attempt.deadline,
          now: new Date(),
        });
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
            reviews: reviews
              .filter((review) => review.state === 'OPEN')
              .map((review) => ({ reviewId: review.id, reason: review.reason })),
            refunds: refundSummaries,
            ...(transactions ? { transactions } : {}),
          },
          ...(internal ? { receiptId: allocation?.receiptId ?? null } : {}),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}

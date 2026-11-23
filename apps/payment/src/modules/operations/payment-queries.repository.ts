import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { ApiError } from '../../platform/http';
import type { paymentSearch } from './payment.dto';
import type { Receipt, PaymentRefund } from '../../generated/prisma/client';
import { PaymentDatabase } from '../database/payment-database';

const missing = () => new ApiError(404, 'NOT_FOUND', 'Resource not found.');
const receiptView = (r: Receipt) => ({
  receiptId: r.id,
  disposition: r.disposition,
  mappingState: r.mappingState,
  amount: r.amount.toString(),
  direction: r.direction,
  bank: r.bank,
  accountLast4: r.account.slice(-4),
  code: r.code,
  attemptId: r.attemptId,
  bankTransactionAt: r.bankTransactionAt,
  observedAt: r.observedAt,
});
const refundView = (r: PaymentRefund) => ({
  refundId: r.id,
  receiptId: r.receiptId,
  bookingId: r.bookingId,
  amount: r.amount.toString(),
  state: r.state,
  lastError: r.lastError,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

@Injectable()
export class PaymentQueries {
  constructor(private readonly database: PaymentDatabase) {}
  async reviews({ page, pageSize, state }: z.infer<typeof paymentSearch>) {
    return this.database.client.$transaction(
      async (tx) => {
        const where = state ? { state } : {};
        const total = await tx.paymentReview.count({ where });
        const rows = await tx.paymentReview.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: pageSize,
          skip: (page - 1) * pageSize,
        });
        const receipts = await tx.receipt.findMany({
          where: { id: { in: rows.map((r) => r.receiptId) } },
        });
        const byId = new Map(receipts.map((r) => [r.id, r]));
        const items = rows.map((r) => ({
          reviewId: r.id,
          reason: r.reason,
          state: r.state,
          createdAt: r.createdAt,
          ...receiptView(byId.get(r.receiptId)!),
        }));
        return { items, total, page, pageSize };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async receipt(id: string) {
    return this.database.client.$transaction(
      async (tx) => {
        const receipt = await tx.receipt.findUnique({ where: { id } });
        if (!receipt) throw missing();
        const aliases = await tx.providerEventAlias.findMany({
          where: { receiptId: id },
          select: { namespace: true, providerId: true },
        });
        const refund = await tx.paymentRefund.findUnique({ where: { receiptId: id } });
        return { ...receiptView(receipt), aliases, refund: refund ? refundView(refund) : null };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async internalReceipt(id: string) {
    return this.database.client.$transaction(
      async (tx) => {
        const receipt = await tx.receipt.findUnique({ where: { id } });
        if (!receipt) throw new ApiError(404, 'NOT_FOUND', 'Receipt not found.');
        const [allocation, intent] = await Promise.all([
          tx.receiptAllocation.findUnique({ where: { receiptId: id } }),
          receipt.attemptId
            ? tx.paymentAttemptIntent.findUnique({ where: { id: receipt.attemptId } })
            : null,
        ]);
        return {
          receiptId: id,
          amount: receipt.amount.toString(),
          bookingId: intent?.bookingId ?? null,
          disposition: receipt.disposition,
          mappingState: receipt.mappingState,
          allocated: !!allocation,
          refundableMappingReady: receipt.mappingState === 'MAPPED',
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async refunds({ page, pageSize, state }: z.infer<typeof paymentSearch>) {
    const where = state ? { state } : {};
    const [total, rows] = await this.database.client.$transaction(
      [
        this.database.client.paymentRefund.count({ where }),
        this.database.client.paymentRefund.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: pageSize,
          skip: (page - 1) * pageSize,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return { items: rows.map(refundView), total, page, pageSize };
  }
  async refund(id: string) {
    return this.database.client.$transaction(
      async (tx) => {
        const refund = await tx.paymentRefund.findUnique({ where: { id } });
        if (!refund) throw missing();
        const receipt = await tx.receipt.findUnique({
          where: { id: refund.receiptId },
          select: { bankAccountId: true },
        });
        return {
          ...refundView(refund),
          compensationKey: refund.compensationKey,
          providerRefundId: refund.providerId,
          bankAccountId: receipt?.bankAccountId ?? null,
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}

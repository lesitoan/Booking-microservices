import { randomUUID } from 'node:crypto';
import type { Message } from '../../contracts/events/messages';
import { PaymentAttemptPolicy } from '../../domain/payment';
import { RefundPolicy, type RefundableReceiptSnapshot } from '../../domain/refund-policy';
import type {
  PaymentCommandRepositoryPort,
  PaymentOutboxPort,
} from '../ports/payment-command.port';
import type { PaymentGatewayPort } from '../ports/payment-provider.port';
import type { PaymentUnitOfWorkPort, TransactionContext } from '../ports/unit-of-work.port';

export class HandlePaymentCommandUseCase {
  constructor(
    private readonly repository: PaymentCommandRepositoryPort,
    private readonly outbox: PaymentOutboxPort,
    private readonly gateway: PaymentGatewayPort,
    private readonly uow: PaymentUnitOfWorkPort,
  ) {}

  async handle(tx: TransactionContext, message: Message): Promise<string[]> {
    switch (message.type) {
      case 'PreparePayment.v1':
        return this.preparePayment(tx, message);
      case 'ClosePaymentAttempt.v1':
        return this.closeInstructions(tx, message);
      case 'RefundReceipt.v1':
        return this.compensationRefund(tx, message);
      case 'RefundCancelledBooking.v1':
        return this.cancelledBookingRefund(tx, message);
      default:
        throw new Error('Unexpected Payment command');
    }
  }

  private async preparePayment(
    tx: TransactionContext,
    message: Message<'PreparePayment'>,
  ): Promise<string[]> {
    const { attemptId, bookingId, ownerId, amount, reservationId, holdExpiresAt } = message.payload;
    const intent = await this.repository.lockAttemptIntent(
      tx,
      attemptId,
      bookingId,
      message.correlationId,
    );
    const at = await this.uow.now(tx);
    const rejectionReason = PaymentAttemptPolicy.evaluatePrepare({
      instructionsClosed: intent.instructions_closed,
      now: at,
      holdExpiresAtIso: holdExpiresAt,
      commandDeadlineIso: message.deadline!,
      providerMode: this.gateway.mode,
    });
    if (rejectionReason) {
      return [
        await this.outbox.replyResult(tx, message, 'PaymentPreparationRejected', {
          attemptId,
          bookingId,
          reason: rejectionReason,
        }),
      ];
    }
    await this.repository.createAwaitingAttempt(tx, {
      attemptId,
      ownerId,
      reservationId,
      amount,
      holdExpiresAt: new Date(holdExpiresAt),
    });
    return [
      await this.outbox.replyResult(tx, message, 'PaymentReady', {
        attemptId,
        bookingId,
        holdExpiresAt,
        state: 'AWAITING_TRANSFER',
      }),
    ];
  }

  private async closeInstructions(
    tx: TransactionContext,
    message: Message<'ClosePaymentAttempt'>,
  ): Promise<string[]> {
    const { attemptId, bookingId } = message.payload;
    await this.repository.lockAttemptIntent(tx, attemptId, bookingId, message.correlationId);
    const attempt = await this.repository.markAttemptInstructionsClosed(tx, attemptId);
    const replyId = await this.outbox.replyResult(tx, message, 'PaymentAttemptClosed', {
      bookingId,
      attemptId,
      instructionsClosed: true,
      currentState: attempt?.state ?? 'CLOSED',
      allocationId: attempt?.allocation_id ?? undefined,
      receiptId: attempt?.receipt_id ?? undefined,
    });
    return [replyId];
  }

  private async ensureRefundIntent(
    tx: TransactionContext,
    receipt: RefundableReceiptSnapshot,
    compensationKey: string,
    sagaId: string | undefined,
    amount = receipt.amount,
  ): Promise<string> {
    const existing = await this.repository.findExistingRefundForReceipt(tx, receipt.id);
    const resolved = RefundPolicy.resolveExistingRefund(
      existing,
      compensationKey,
      Boolean(sagaId),
    );
    if (resolved) return resolved.reuseId;
    const refundId = randomUUID();
    await this.repository.insertRefundIntent(tx, {
      id: refundId,
      receiptId: receipt.id,
      bookingId: receipt.booking_id,
      sagaId: sagaId ?? null,
      compensationKey,
      amount,
    });
    return refundId;
  }

  private async compensationRefund(
    tx: TransactionContext,
    message: Message<'RefundReceipt'>,
  ): Promise<string[]> {
    const payload = message.payload;
    const receipt = await this.repository.lockRefundableReceipt(tx, payload.receiptId);
    RefundPolicy.assertCompensationRefundable(receipt, payload);
    const refundId = await this.ensureRefundIntent(
      tx,
      receipt,
      payload.compensationKey,
      message.correlationId,
    );
    return [
      await this.outbox.replyResult(tx, message, 'RefundPending', {
        bookingId: payload.bookingId,
        receiptId: receipt.id,
        compensationKey: payload.compensationKey,
        refundId,
        state: 'PENDING',
      }),
    ];
  }

  private async cancelledBookingRefund(
    tx: TransactionContext,
    message: Message<'RefundCancelledBooking'>,
  ): Promise<string[]> {
    const payload = message.payload;
    const receipt = await this.repository.lockRefundableReceipt(tx, payload.receiptId);
    const { requiresReconciliation } = RefundPolicy.evaluateCancelledBookingRefund(
      receipt,
      payload,
    );
    const refundId = await this.ensureRefundIntent(
      tx,
      receipt,
      payload.compensationKey,
      message.correlationId,
      payload.amount,
    );
    if (requiresReconciliation) {
      await this.repository.scheduleReconciliation(tx, { receiptId: receipt.id });
    }
    return [
      await this.outbox.replyResult(tx, message, 'RefundPending', {
        bookingId: payload.bookingId,
        receiptId: receipt.id,
        compensationKey: payload.compensationKey,
        refundId,
        state: 'PENDING',
      }),
    ];
  }
}

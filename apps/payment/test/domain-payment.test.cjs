const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { disposition, PaymentAttemptPolicy } = require('../dist/domain/payment');
const { RefundPolicy } = require('../dist/domain/refund-policy');
const { ProcessWebhookUseCase } = require('../dist/application/use-cases/process-webhook.use-case');

const config = {
  mode: 'sandbox',
  bankCode: 'ICB',
  bankName: 'VietinBank',
  account: '1029384756',
};

function baseTransfer(overrides = {}) {
  return {
    namespace: 'WEBHOOK',
    providerId: '991',
    bank: 'VietinBank',
    account: '1029384756',
    code: 'BK00000123',
    direction: 'in',
    amount: '1500000',
    reference: 'FT12345',
    bankTransactionAt: '2026-12-01T10:01:00.000Z',
    ...overrides,
  };
}

test('disposition classifies incoming/outgoing transfers accurately across all business cases', () => {
  const now = new Date('2026-12-01T10:01:00.000Z');
  const openAttempt = {
    amount: '1500000',
    allocation: false,
    instructionsClosed: false,
    deadline: new Date('2026-12-01T10:10:00.000Z'),
    state: 'AWAITING_TRANSFER',
  };

  assert.equal(disposition(baseTransfer(), config, openAttempt, now), 'ALLOCATED');
  assert.equal(disposition(baseTransfer({ direction: 'out' }), config, openAttempt, now), 'OUTGOING_IGNORED');
  assert.equal(disposition(baseTransfer({ bank: 'VCB' }), config, openAttempt, now), 'WRONG_BANK');
  assert.equal(disposition(baseTransfer({ account: '0000' }), config, openAttempt, now), 'WRONG_ACCOUNT');
  assert.equal(disposition(baseTransfer(), config, undefined, now), 'UNMATCHED');
  assert.equal(disposition(baseTransfer(), config, { ...openAttempt, allocation: true }, now), 'EXTRA_PAYMENT');
  assert.equal(disposition(baseTransfer({ amount: '900000' }), config, openAttempt, now), 'AMOUNT_MISMATCH');
  assert.equal(
    disposition(baseTransfer(), config, { ...openAttempt, instructionsClosed: true }, now),
    'LATE_PAYMENT',
  );
});

test('PaymentAttemptPolicy and RefundPolicy enforce domain invariants without database dependencies', () => {
  assert.equal(
    PaymentAttemptPolicy.evaluatePrepare({
      instructionsClosed: true,
      now: new Date('2026-12-01T10:00:00.000Z'),
      holdExpiresAtIso: '2026-12-01T10:10:00.000Z',
      commandDeadlineIso: '2026-12-01T10:10:00.000Z',
      providerMode: 'sandbox',
    }),
    'ATTEMPT_CLOSED',
  );

  const settledReceipt = {
    id: randomUUID(),
    amount: '1000000',
    direction: 'in',
    disposition: 'ALLOCATED',
    mapping_state: 'WEBHOOK_ONLY',
    api_transaction_id: null,
    bank_account_id: null,
    booking_id: randomUUID(),
    reservation_id: randomUUID(),
    allocated: true,
  };

  assert.throws(
    () => RefundPolicy.assertAdminRefundable(settledReceipt),
    (err) => err.code === 'RECEIPT_NOT_REFUNDABLE' && err.status === 409,
  );

  const cancellationId = randomUUID();
  const evalResult = RefundPolicy.evaluateCancelledBookingRefund(settledReceipt, {
    bookingId: settledReceipt.booking_id,
    cancellationId,
    compensationKey: 'confirmed-cancel:' + cancellationId,
    refundPercent: 80,
    amount: '800000',
    reservationClosedProof: {
      bookingId: settledReceipt.booking_id,
      reservationId: settledReceipt.reservation_id,
    },
  });
  assert.deepEqual(evalResult, { requiresReconciliation: true });
});

test('ProcessWebhookUseCase authenticates, decodes, and persists transfers via ports', async () => {
  let storedTransfer;
  const useCase = new ProcessWebhookUseCase(
    {
      ...config,
      authenticates: (h) => h === 'Apikey secret',
      instruction: () => null,
    },
    () => baseTransfer(),
    {
      async receiveTransfer(_tx, transfer) {
        storedTransfer = transfer;
        return true;
      },
    },
    {
      async runInTransaction(fn) {
        return fn({});
      },
    },
  );

  const unauthorized = await useCase.execute(Buffer.from('{}'), 'wrong', 'corr-1');
  assert.deepEqual(unauthorized, { status: 401, success: false });

  const accepted = await useCase.execute(Buffer.from('{}'), 'Apikey secret', 'corr-2');
  assert.deepEqual(accepted, { status: 201, success: true });
  assert.equal(storedTransfer.code, 'BK00000123');
});

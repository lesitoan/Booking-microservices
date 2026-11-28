import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { PaymentGatewayPort } from '../../../application/ports/payment-provider.port';
import type { Transfer } from '../../../domain/payment';
import { env, profile } from '../../../platform/config';
import { ApiError } from '../../../platform/http';

export const paymentCodePattern = /^BK[0-9]{8}$/;

const positiveIntAmount = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const providerDateSchema = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/)
  .refine((value) => !Number.isNaN(Date.parse(value.replace(' ', 'T') + '+07:00')));
const absentCodeSchema = z.union([z.string().max(100), z.literal(0), z.null()]).optional();
const sepayWebhookSchema = z.object({
  id: positiveIntAmount,
  gateway: z.string().min(1).max(100),
  accountNumber: z.string().min(1).max(40),
  transactionDate: providerDateSchema,
  transferType: z.enum(['in', 'out']),
  transferAmount: positiveIntAmount,
  code: absentCodeSchema,
  referenceCode: absentCodeSchema,
});

const sha256 = (value: string) => createHash('sha256').update(value).digest();

function verifyApiKeyHeader(header: string | undefined, expectedDigest: Buffer): boolean {
  return Boolean(header && header.length < 512 && timingSafeEqual(sha256(header), expectedDigest));
}

function bankInstruction(
  provider: Pick<PaymentGatewayPort, 'bankName' | 'bankCode' | 'account'>,
  amount: string,
  paymentCode: string,
  deadline: Date,
) {
  const query = new URLSearchParams({ acc: provider.account, bank: provider.bankCode, amount, des: paymentCode });
  return {
    bankName: provider.bankName,
    accountNumber: provider.account,
    amount,
    currency: 'VND',
    paymentCode,
    deadline: deadline.toISOString(),
    qrUrl: 'https://vietqr.app/img?' + query.toString(),
  };
}

export class DisabledPaymentGatewayStrategy implements PaymentGatewayPort {
  readonly mode = 'disabled' as const;
  readonly bankCode = '';
  readonly bankName = '';
  readonly account = '';

  authenticates = (): boolean => false;
  instruction = (amount: string, paymentCode: string, deadline: Date) =>
    bankInstruction(this, amount, paymentCode, deadline);
}

export class TestPaymentGatewayStrategy implements PaymentGatewayPort {
  readonly mode = 'test' as const;
  readonly bankCode = 'TEST';
  readonly bankName = 'Test Bank';
  readonly account = '9999999999';
  private readonly expectedDigest: Buffer;

  constructor(webhookKey: string) {
    this.expectedDigest = sha256('Apikey ' + webhookKey);
  }

  authenticates = (header: string | undefined): boolean =>
    verifyApiKeyHeader(header, this.expectedDigest);

  instruction = (amount: string, paymentCode: string, deadline: Date): unknown => ({
    bankName: this.bankName,
    accountNumber: this.account,
    amount,
    currency: 'VND',
    paymentCode,
    deadline: deadline.toISOString(),
    qrUrl: null,
  });
}

export class SePaySandboxGatewayStrategy implements PaymentGatewayPort {
  readonly mode = 'sandbox' as const;
  private readonly expectedDigest: Buffer;

  constructor(
    readonly bankCode: string,
    readonly bankName: string,
    readonly account: string,
    webhookKey: string,
  ) {
    if (
      !/^[A-Za-z0-9_-]{2,40}$/.test(bankCode) ||
      !/^[A-Za-z0-9]{4,40}$/.test(account)
    ) {
      throw new Error('Invalid configuration SEPAY_BANK_CODE or SEPAY_ACCOUNT_NUMBER');
    }
    this.expectedDigest = sha256('Apikey ' + webhookKey);
  }

  authenticates = (header: string | undefined): boolean =>
    verifyApiKeyHeader(header, this.expectedDigest);

  instruction = (amount: string, paymentCode: string, deadline: Date) =>
    bankInstruction(this, amount, paymentCode, deadline);
}

export function createPaymentGatewayStrategy(): PaymentGatewayPort {
  const mode = z
    .enum(['disabled', 'sandbox', 'test'])
    .parse(process.env.PAYMENT_ADAPTER || 'disabled');
  if (mode === 'test' && profile() !== 'test') {
    throw new Error('Invalid configuration PAYMENT_ADAPTER');
  }
  if (profile() === 'demo' && mode !== 'sandbox') {
    throw new Error('Invalid configuration PAYMENT_ADAPTER');
  }
  if (mode === 'disabled') return new DisabledPaymentGatewayStrategy();
  if (mode === 'test') return new TestPaymentGatewayStrategy(env('TEST_WEBHOOK_KEY'));
  return new SePaySandboxGatewayStrategy(
    env('SEPAY_BANK_CODE'),
    env('SEPAY_BANK_NAME'),
    env('SEPAY_ACCOUNT_NUMBER'),
    env('SEPAY_WEBHOOK_KEY'),
  );
}

export function normalizeSePayWebhookPayload(body: unknown): Transfer {
  if (!Buffer.isBuffer(body)) {
    throw new ApiError(400, 'INVALID_JSON', 'Expected JSON webhook body.');
  }
  let value: unknown;
  try {
    value = JSON.parse(body.toString('utf8'));
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Webhook JSON cannot be parsed.');
  }
  const parsed = sepayWebhookSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(
      422,
      'VALIDATION_ERROR',
      'Webhook payload does not match the SePay contract.',
    );
  }
  const input = parsed.data;
  return {
    namespace: 'WEBHOOK',
    providerId: String(input.id),
    bank: input.gateway,
    account: input.accountNumber,
    code:
      typeof input.code === 'string' && paymentCodePattern.test(input.code) ? input.code : null,
    direction: input.transferType,
    amount: String(input.transferAmount),
    reference:
      typeof input.referenceCode === 'string' && input.referenceCode ? input.referenceCode : null,
    bankTransactionAt: new Date(input.transactionDate.replace(' ', 'T') + '+07:00').toISOString(),
  };
}

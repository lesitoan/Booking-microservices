import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { env, profile } from '../../platform/config';
import { ApiError } from '../../platform/http';
import type { Transfer, TransferConfiguration } from '../../domain/payment';

export const codePattern = /^BK[0-9]{8}$/;
const amount = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const providerDate = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/)
  .refine((value) => !Number.isNaN(Date.parse(value.replace(' ', 'T') + '+07:00')));
const absentCode = z.union([z.string().max(100), z.literal(0), z.null()]).optional();
const webhook = z.object({
  id: amount,
  gateway: z.string().min(1).max(100),
  accountNumber: z.string().min(1).max(40),
  transactionDate: providerDate,
  transferType: z.enum(['in', 'out']),
  transferAmount: amount,
  code: absentCode,
  referenceCode: absentCode,
});

const digest = (value: string) => createHash('sha256').update(value).digest();

export type ProviderSetup = TransferConfiguration & {
  authenticates: (header: string | undefined) => boolean;
  instruction: (amount: string, code: string, deadline: Date) => unknown;
};

export function providerSetup(): ProviderSetup {
  const mode = z
    .enum(['disabled', 'sandbox', 'test'])
    .parse(process.env.PAYMENT_ADAPTER || 'disabled');
  if (mode === 'test' && profile() !== 'test') throw Error('Invalid configuration PAYMENT_ADAPTER');
  if (profile() === 'demo' && mode !== 'sandbox')
    throw Error('Invalid configuration PAYMENT_ADAPTER');
  const test = mode === 'test';
  const bankCode = test ? 'TEST' : mode === 'sandbox' ? env('SEPAY_BANK_CODE') : '';
  const bankName = test ? 'Test Bank' : mode === 'sandbox' ? env('SEPAY_BANK_NAME') : '';
  const account = test ? '9999999999' : mode === 'sandbox' ? env('SEPAY_ACCOUNT_NUMBER') : '';
  const webhookSecret = test
    ? env('TEST_WEBHOOK_KEY')
    : mode === 'sandbox'
      ? env('SEPAY_WEBHOOK_KEY')
      : '';
  if (
    mode === 'sandbox' &&
    (!/^[A-Za-z0-9_-]{2,40}$/.test(bankCode) || !/^[A-Za-z0-9]{4,40}$/.test(account))
  ) {
    throw Error('Invalid configuration SEPAY_BANK_CODE or SEPAY_ACCOUNT_NUMBER');
  }
  const expected = digest('Apikey ' + webhookSecret);
  return {
    mode,
    bankCode,
    bankName,
    account,
    authenticates: (header) =>
      mode !== 'disabled' &&
      !!header &&
      header.length < 512 &&
      timingSafeEqual(digest(header), expected),
    instruction: (amount, paymentCode, deadline) => {
      const query = new URLSearchParams({ acc: account, bank: bankCode, amount, des: paymentCode });
      return {
        bankName,
        accountNumber: account,
        amount,
        currency: 'VND',
        paymentCode,
        deadline: deadline.toISOString(),
        qrUrl: test ? null : 'https://vietqr.app/img?' + query.toString(),
      };
    },
  };
}

export function decodeWebhook(body: unknown): Transfer {
  if (!Buffer.isBuffer(body))
    throw new ApiError(400, 'INVALID_JSON', 'Expected JSON webhook body.');
  let value: unknown;
  try {
    value = JSON.parse(body.toString('utf8'));
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Webhook JSON cannot be parsed.');
  }
  const parsed = webhook.safeParse(value);
  if (!parsed.success)
    throw new ApiError(
      422,
      'VALIDATION_ERROR',
      'Webhook payload does not match the SePay contract.',
    );
  const input = parsed.data;
  return {
    namespace: 'WEBHOOK',
    providerId: String(input.id),
    bank: input.gateway,
    account: input.accountNumber,
    code: typeof input.code === 'string' && codePattern.test(input.code) ? input.code : null,
    direction: input.transferType,
    amount: String(input.transferAmount),
    reference:
      typeof input.referenceCode === 'string' && input.referenceCode ? input.referenceCode : null,
    bankTransactionAt: new Date(input.transactionDate.replace(' ', 'T') + '+07:00').toISOString(),
  };
}

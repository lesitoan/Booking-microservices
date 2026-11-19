import { z } from 'zod';
import { env } from '../../platform/config';
import { uuid } from '../../contracts/http';
import type { Transfer } from '../../domain/payment';
import { codePattern, type ProviderSetup } from './sepay-provider';

const base = 'https://userapi-sandbox.sepay.vn';
const rawTransaction = z.object({
  id: uuid,
  bank_account_id: uuid,
  account_number: z.string(),
  bank_brand_name: z.string(),
  transaction_date: z.string().regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/),
  transfer_type: z.enum(['in', 'out']),
  code: z.string().nullish(),
  reference_number: z.string().nullish(),
  amount_in: z.coerce.number().int().nonnegative(),
  amount_out: z.coerce.number().int().nonnegative(),
});
const pageReply = z.object({
  status: z.literal('success'),
  data: z.array(rawTransaction),
  meta: z.object({ pagination: z.object({ has_more: z.boolean() }) }),
});
const refundReply = z.object({
  status: z.literal('success'),
  data: z.object({
    refund_id: z.string().min(1).max(100),
    amount: z.coerce.number().int().positive(),
    currency: z.literal('VND'),
    status: z.enum(['pending', 'succeeded', 'failed', 'rejected']),
  }),
});

export type RefundCall = {
  providerId: string;
  state: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REJECTED';
};
export type RefundInput = {
  transactionId: string;
  bankAccountId: string;
  amount: string;
  key: string;
  providerId?: string;
};

export class ProviderFailure extends Error {
  constructor(
    readonly code: string,
    readonly terminal = false,
  ) {
    super(code);
  }
}

function normalized(row: z.infer<typeof rawTransaction>): Transfer {
  const amount = row.transfer_type === 'in' ? row.amount_in : row.amount_out;
  if (amount <= 0) throw new ProviderFailure('BAD_TRANSACTION_AMOUNT');
  return {
    namespace: 'API',
    providerId: row.id,
    bankAccountId: row.bank_account_id,
    bank: row.bank_brand_name,
    account: row.account_number,
    code: row.code && codePattern.test(row.code) ? row.code : null,
    reference: row.reference_number || null,
    direction: row.transfer_type,
    amount: String(amount),
    bankTransactionAt: new Date(row.transaction_date.replace(' ', 'T') + '+07:00').toISOString(),
  };
}

export class SePayApi {
  private readonly token: string;
  private readonly accountId: string | undefined;

  constructor(private readonly provider: ProviderSetup) {
    this.token = env('SEPAY_SANDBOX_API_TOKEN');
    this.accountId = process.env.SEPAY_BANK_ACCOUNT_ID
      ? uuid.parse(process.env.SEPAY_BANK_ACCOUNT_ID)
      : undefined;
  }

  private async fetch(path: string, options: RequestInit = {}): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(new URL(path, base), {
        ...options,
        redirect: 'error',
        signal: AbortSignal.timeout(4500),
        headers: {
          Authorization: 'Bearer ' + this.token,
          Accept: 'application/json',
          ...options.headers,
        },
      });
    } catch {
      throw new ProviderFailure('PROVIDER_TIMEOUT');
    }
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = z.object({ error_code: z.string().max(80).optional() }).safeParse(body);
      const code = error.success ? error.data.error_code : undefined;
      const terminal = [
        'unsupported_bank',
        'unsupported_currency',
        'not_available',
        'not_refundable',
        'already_refunded',
        'no_original_transaction',
        'unsupported_amount_precision',
      ].includes(code ?? '');
      throw new ProviderFailure(
        code && /^[a-z_]+$/.test(code) ? code.toUpperCase() : 'PROVIDER_HTTP_' + response.status,
        terminal,
      );
    }
    return body;
  }

  async transactions(
    query: Record<string, string>,
  ): Promise<{ rows: Transfer[]; cursor: string | undefined }> {
    const result: Transfer[] = [];
    let cursor: string | undefined;
    for (let page = 1; page <= 100; page++) {
      const params = new URLSearchParams({
        ...query,
        page: String(page),
        per_page: '100',
        transaction_date_sort: 'asc',
      });
      if (this.accountId) params.set('bank_account_id', this.accountId);
      const data = pageReply.safeParse(await this.fetch('/v2/transactions?' + params));
      if (!data.success) throw new ProviderFailure('TRANSACTION_SCHEMA_MISMATCH');
      for (const row of data.data.data) {
        cursor = row.id;
        if (
          (!this.accountId || row.bank_account_id === this.accountId) &&
          row.account_number === this.provider.account
        ) {
          result.push(normalized(row));
        }
      }
      if (!data.data.meta.pagination.has_more) return { rows: result, cursor };
    }
    throw new ProviderFailure('RECONCILE_PAGE_LIMIT');
  }

  async refund(input: RefundInput): Promise<RefundCall> {
    const path = input.providerId
      ? '/v2/bank-accounts/' +
        input.bankAccountId +
        '/refunds/' +
        encodeURIComponent(input.providerId)
      : '/v2/transactions/' + input.transactionId + '/refund';
    const options: RequestInit = input.providerId
      ? {}
      : {
          method: 'POST',
          headers: { 'X-Idempotency-Key': input.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refund_amount: Number(input.amount) }),
        };
    const parsed = refundReply.safeParse(await this.fetch(path, options));
    if (
      !parsed.success ||
      String(parsed.data.data.amount) !== input.amount ||
      (input.providerId && parsed.data.data.refund_id !== input.providerId)
    ) {
      throw new ProviderFailure('REFUND_SCHEMA_MISMATCH');
    }
    const result = parsed.data.data;
    return {
      providerId: result.refund_id,
      state: result.status.toUpperCase() as RefundCall['state'],
    };
  }
}

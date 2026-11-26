import { randomUUID } from 'node:crypto';
import type { Database } from '../../platform/database';

import type { Transfer } from '../../domain/payment';
import { ProviderFailure, type RefundCall, type RefundInput } from '../providers/sepay-api';

type StoredTransfer = Transfer & { refundOutcome?: 'timeout-after-submit' | 'rejected' };

export class TestProvider {
  constructor(private readonly pool: Database) {}

  async transactions(
    query: Record<string, string>,
  ): Promise<{ rows: Transfer[]; cursor: string | undefined }> {
    const { rows } = await this.pool.query<{ transfer: StoredTransfer }>(
      "SELECT transfer FROM test_provider_transactions ORDER BY transfer->>'bankTransactionAt',id",
    );
    const from = query.transaction_date_from
      ? Date.parse(query.transaction_date_from.replace(' ', 'T') + '+07:00')
      : -Infinity;
    const to = query.transaction_date_to
      ? Date.parse(query.transaction_date_to.replace(' ', 'T') + '+07:00')
      : Infinity;
    const all = rows.map((item) => item.transfer);
    const offset = query.since_id
      ? all.findIndex((item) => item.providerId === query.since_id) + 1
      : 0;
    const filtered = all
      .slice(offset)
      .filter(
        (item) =>
          (!query.q || item.code === query.q) &&
          (!query.reference_number || item.reference === query.reference_number) &&
          Date.parse(item.bankTransactionAt) >= from &&
          Date.parse(item.bankTransactionAt) <= to,
      );
    return { rows: filtered, cursor: filtered.at(-1)?.providerId };
  }

  async refund(input: RefundInput): Promise<RefundCall> {
    const {
      rows: [record],
    } = await this.pool.query<{ transfer: StoredTransfer }>(
      'SELECT transfer FROM test_provider_transactions WHERE id=$1',
      [input.transactionId],
    );
    if (!record || BigInt(input.amount) <= 0n || BigInt(input.amount) > BigInt(record.transfer.amount))
      throw new ProviderFailure('INVALID_TEST_REFUND', true);
    if (input.providerId) {
      const found = await this.pool.query(
        'SELECT id FROM test_provider_refunds WHERE id=$1 AND provider_key=$2',
        [input.providerId, input.key],
      );
      if (!found.rowCount) throw new ProviderFailure('TEST_REFUND_NOT_FOUND');
      return {
        providerId: input.providerId,
        state: record.transfer.refundOutcome === 'rejected' ? 'REJECTED' : 'SUCCEEDED',
      };
    }
    const {
      rows: [operation],
    } = await this.pool.query<{
      id: string;
      calls: number;
      amount: string;
      transaction_id: string;
    }>(
      'INSERT INTO test_provider_refunds(provider_key,id,transaction_id,amount) VALUES ($1,$2,$3,$4) ' +
        'ON CONFLICT(provider_key) DO UPDATE SET calls=test_provider_refunds.calls+1 RETURNING id,calls,amount::text,transaction_id',
      [input.key, randomUUID(), input.transactionId, input.amount],
    );
    if (operation.amount !== input.amount || operation.transaction_id !== input.transactionId) {
      throw new ProviderFailure('TEST_REFUND_KEY_CONFLICT');
    }
    if (operation.calls === 1 && record.transfer.refundOutcome === 'timeout-after-submit')
      throw new ProviderFailure('PROVIDER_TIMEOUT');
    return { providerId: operation.id, state: 'PENDING' };
  }
}

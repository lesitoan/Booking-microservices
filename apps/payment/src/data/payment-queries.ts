import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import type { z } from 'zod';
import { DATABASE_POOL } from '../../../../packages/technical/database.module';
import { ApiError } from '../../../../packages/technical/http';
import { refundReceipt } from './refunds';
import type { paymentSearch } from '../dto/payment.dto';
const refundFields =
  'id AS "refundId",receipt_id AS "receiptId",booking_id AS "bookingId",amount::text,state,last_error AS "lastError",created_at AS "createdAt",updated_at AS "updatedAt"';
const receiptFields =
  'r.id AS "receiptId",r.disposition,r.mapping_state AS "mappingState",r.amount::text,r.direction,r.bank,right(r.account,4) AS "accountLast4",r.code,r.attempt_id AS "attemptId",r.bank_transaction_at AS "bankTransactionAt",r.observed_at AS "observedAt"';
const missing = () => new ApiError(404, 'NOT_FOUND', 'Resource not found.');

async function list(db: Pool, fields: string, from: string, query: z.infer<typeof paymentSearch>) {
  const { page, pageSize, state } = query;
  const result = await db.query<{ items: unknown[]; total: number }>(
    'WITH records AS MATERIALIZED (SELECT ' +
      fields +
      ' FROM ' +
      from +
      ' WHERE ($1::text IS NULL OR state=$1)) SELECT (SELECT count(*)::int FROM records) AS total,' +
      'coalesce(jsonb_agg(to_jsonb(p) ORDER BY p."createdAt" DESC),\'[]\') AS items FROM' +
      ' (SELECT * FROM records ORDER BY "createdAt" DESC LIMIT $2 OFFSET $3) p',
    [state ?? null, pageSize, (page - 1) * pageSize],
  );
  return { ...result.rows[0], page, pageSize };
}

@Injectable()
export class PaymentQueries {
  constructor(@Inject(DATABASE_POOL) private readonly pool: Pool) {}
  reviews(query: z.infer<typeof paymentSearch>) {
    return list(
      this.pool,
      'v.id AS "reviewId",v.reason,v.state,v.created_at AS "createdAt",' + receiptFields,
      'payment_reviews v JOIN receipts r ON r.id=v.receipt_id',
      query,
    );
  }
  async receipt(id: string) {
    const {
      rows: [receipt],
    } = await this.pool.query('SELECT ' + receiptFields + ' FROM receipts r WHERE id=$1', [id]);
    if (!receipt) throw missing();
    const aliases = await this.pool.query(
      'SELECT namespace,provider_id AS "providerId" FROM provider_event_aliases WHERE receipt_id=$1',
      [id],
    );
    const refunds = await this.pool.query(
      'SELECT ' + refundFields + ' FROM payment_refunds WHERE receipt_id=$1',
      [id],
    );
    return { ...receipt, aliases: aliases.rows, refund: refunds.rows[0] ?? null };
  }
  async internalReceipt(id: string) {
    const receipt = await refundReceipt(this.pool, id);
    return {
      receiptId: receipt.id,
      amount: receipt.amount,
      bookingId: receipt.booking_id,
      disposition: receipt.disposition,
      mappingState: receipt.mapping_state,
      allocated: receipt.allocated,
      refundableMappingReady: receipt.mapping_state === 'MAPPED',
    };
  }
  refunds(query: z.infer<typeof paymentSearch>) {
    return list(this.pool, refundFields, 'payment_refunds', query);
  }
  async refund(id: string) {
    const {
      rows: [data],
    } = await this.pool.query(
      'SELECT ' +
        refundFields +
        ',compensation_key AS "compensationKey",provider_id AS "providerRefundId" FROM payment_refunds WHERE id=$1',
      [id],
    );
    if (!data) throw missing();
    return data;
  }
}

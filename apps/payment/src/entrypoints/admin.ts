import type { Express, Request, Response } from 'express';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import { uuid, pagination } from '../../../../packages/contracts/http';
import { actor, requireBooking } from '../../../../packages/technical/auth';
import { transaction } from '../../../../packages/technical/db';
import { ApiError, parse, reply } from '../../../../packages/technical/http';
import { idempotent, idempotencyKey, sendIdempotent } from '../../../../packages/technical/idempotency';
import { adminRefund, refundReceipt, retryRefund } from '../data/refunds';
import { schedule } from '../data/reconcile';

const base = '/api/v1/admin/payments';
const reason = z.string().trim().min(1).max(255);
const reasonBody = z.strictObject({ reason });
const reconcileBody = z.strictObject({ reason, attemptId: uuid.optional(), receiptId: uuid.optional() })
  .refine(form => !(form.attemptId && form.receiptId));
const listed = z.strictObject({ ...pagination, state: z.string().regex(/^[A-Z_]{1,30}$/).optional() });
const refundFields = 'id AS "refundId",receipt_id AS "receiptId",booking_id AS "bookingId",amount::text,state,last_error AS "lastError",created_at AS "createdAt",updated_at AS "updatedAt"';
const receiptFields = 'r.id AS "receiptId",r.disposition,r.mapping_state AS "mappingState",r.amount::text,r.direction,r.bank,right(r.account,4) AS "accountLast4",r.code,r.attempt_id AS "attemptId",r.bank_transaction_at AS "bankTransactionAt",r.observed_at AS "observedAt"';
const missing = () => new ApiError(404, 'NOT_FOUND', 'Resource not found.');

async function list(db: Pool, fields: string, from: string, query: z.infer<typeof listed>) {
  const { page, pageSize, state } = query;
  const result = await db.query<{ items: unknown[]; total: number }>(
    'WITH records AS MATERIALIZED (SELECT ' + fields + ' FROM ' + from +
    ' WHERE ($1::text IS NULL OR state=$1)) SELECT (SELECT count(*)::int FROM records) AS total,' +
    "coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.\"createdAt\" DESC),'[]') AS items FROM" +
    ' (SELECT * FROM records ORDER BY "createdAt" DESC LIMIT $2 OFFSET $3) p',
    [state ?? null, pageSize, (page - 1) * pageSize],
  );
  return { ...result.rows[0], page, pageSize };
}

export function mountPaymentOperations(server: Express, pool: Pool, enabled: boolean): void {
  const id = (request: Request) => parse(uuid, request.params.id);
  const unavailable = () => new ApiError(503, 'DEPENDENCY_UNAVAILABLE', 'The payment adapter is disabled.');
  const mutate = async <T extends { reason: string }>(
    request: Request, response: Response, operation: string, resource: string | undefined,
    schema: z.ZodType<T>, work: (db: PoolClient, input: T) => Promise<{ resourceId: string; data: unknown }>,
  ) => {
    const admin = await actor(request, 'ADMIN');
    if (!enabled) throw unavailable();
    const input = parse(schema, request.body);
    const key = idempotencyKey(request);
    const value = await transaction(pool, db => idempotent(db, {
      actorId: admin.id, operation, resource, key, correlationId: response.locals.correlationId,
    }, input, async () => {
      const { resourceId, data } = await work(db, input);
      await db.query("INSERT INTO payment_audit(actor_id,operation,resource_id,reason,result) VALUES ($1,$2,$3,$4,'ACCEPTED')",
        [admin.id, operation, resourceId, input.reason]);
      return { status: 202, data };
    }));
    sendIdempotent(response, value);
  };

  server.post('/api/v1/payments/:id/check', async (request, response) => {
    const customer = await actor(request, 'CUSTOMER');
    if (!enabled) throw unavailable();
    const resource = id(request);
    const key = idempotencyKey(request);
    parse(z.strictObject({}).default({}), request.body);
    const value = await transaction(pool, db => idempotent(db, {
      actorId: customer.id, operation: 'checkPayment', resource, key, correlationId: response.locals.correlationId,
    }, {}, async () => ({
      status: 202, data: await schedule(db, { attemptId: resource, customerId: customer.id }),
    })));
    sendIdempotent(response, value);
  });
  server.get(base + '/reviews', async (request, response) => {
    await actor(request, 'ADMIN');
    const result = await list(pool, 'v.id AS "reviewId",v.reason,v.state,v.created_at AS "createdAt",' + receiptFields,
      'payment_reviews v JOIN receipts r ON r.id=v.receipt_id', parse(listed, request.query));
    reply(response, 200, result.items, { page: result.page, pageSize: result.pageSize, total: result.total });
  });
  server.get(base + '/receipts/:id', async (request, response) => {
    await actor(request, 'ADMIN');
    const resourceId = id(request);
    const { rows: [receipt] } = await pool.query('SELECT ' + receiptFields + ' FROM receipts r WHERE id=$1', [resourceId]);
    if (!receipt) throw missing();
    const aliases = await pool.query('SELECT namespace,provider_id AS "providerId" FROM provider_event_aliases WHERE receipt_id=$1',
      [resourceId]);
    const refunds = await pool.query('SELECT ' + refundFields + ' FROM payment_refunds WHERE receipt_id=$1', [resourceId]);
    reply(response, 200, { ...receipt, aliases: aliases.rows, refund: refunds.rows[0] ?? null });
  });
  server.get('/internal/v1/payment/receipts/:id', async (request, response) => {
    await requireBooking(request, 'payment', 'receipt:read');
    const receipt = await refundReceipt(pool, id(request));
    reply(response, 200, {
      receiptId: receipt.id, amount: receipt.amount, bookingId: receipt.booking_id, disposition: receipt.disposition,
      mappingState: receipt.mapping_state, allocated: receipt.allocated, refundableMappingReady: receipt.mapping_state === 'MAPPED',
    });
  });
  server.get(base + '/refunds', async (request, response) => {
    await actor(request, 'ADMIN');
    const result = await list(pool, refundFields, 'payment_refunds', parse(listed, request.query));
    reply(response, 200, result.items, { page: result.page, pageSize: result.pageSize, total: result.total });
  });
  server.get(base + '/refunds/:id', async (request, response) => {
    await actor(request, 'ADMIN');
    const { rows: [data] } = await pool.query('SELECT ' + refundFields + ',compensation_key AS "compensationKey",provider_id AS "providerRefundId" FROM payment_refunds WHERE id=$1',
      [id(request)]);
    if (!data) throw missing();
    reply(response, 200, data);
  });
  server.post(base + '/reconcile', async (request, response) => {
    await mutate(request, response, 'reconcile', undefined, reconcileBody, async (db, input) => {
      const job = await schedule(db, input);
      return { resourceId: job.jobId, data: job };
    });
  });
  server.post(base + '/receipts/:id/refund', async (request, response) => {
    const receiptId = id(request);
    await mutate(request, response, 'refundReceipt', receiptId, reasonBody, async db => {
      const refundId = await adminRefund(db, receiptId);
      return { resourceId: refundId, data: { refundId, state: 'INTENT_STORED' } };
    });
  });
  server.post(base + '/refunds/:id/retry', async (request, response) => {
    const refundId = id(request);
    await mutate(request, response, 'retryRefund', refundId, reasonBody, async db => {
      const state = await retryRefund(db, refundId);
      return { resourceId: refundId, data: { refundId, state } };
    });
  });
}

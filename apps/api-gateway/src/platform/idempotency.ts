import { createHash } from 'node:crypto';
import type { SqlSession } from './database';
import type { Request, Response } from 'express';
import { uuid } from '../contracts/http';
import { ApiError } from './http';

export function idempotencyKey(request: Request): string {
  const key = uuid.safeParse(request.get('Idempotency-Key'));
  if (!key.success)
    throw new ApiError(422, 'IDEMPOTENCY_KEY_REQUIRED', 'A UUID Idempotency-Key is required.');
  return key.data;
}

export function ifMatch(request: Request): number {
  const value = request.get('If-Match');
  if (!value) throw new ApiError(428, 'PRECONDITION_REQUIRED', 'If-Match is required.');
  if (!/^"[1-9]\d{0,9}"$/.test(value))
    throw new ApiError(422, 'VALIDATION_ERROR', 'If-Match must contain a version.');
  return Number(value.slice(1, -1));
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, entry]) => [key, canonical(entry)]),
    );
  }
  return value;
}

export function fingerprint(value: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(canonical(value)))
    .digest('hex');
}

export type IdempotentResponse = {
  status: number;
  body: { data: unknown; meta: { correlationId: string } };
};

export async function idempotent(
  db: SqlSession,
  scope: {
    actorId: string;
    operation: string;
    resource?: string;
    key: string;
    correlationId: string;
  },
  input: unknown,
  work: () => Promise<{ status: number; data: unknown }>,
): Promise<IdempotentResponse> {
  const { actorId, operation, resource = '', key, correlationId } = scope;
  const identity = [actorId, operation, resource, key];
  const lock = await db.query<{ acquired: boolean }>(
    'SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS acquired',
    [identity.join(':')],
  );
  if (!lock.rows[0].acquired)
    throw new ApiError(409, 'REQUEST_IN_PROGRESS', 'This request is still running.');
  const hash = fingerprint(input);
  const existing = await db.query<IdempotentResponse & { fingerprint: string }>(
    'SELECT fingerprint,status,body FROM http_idempotency WHERE actor_id=$1 AND operation=$2 AND resource=$3 AND key=$4',
    identity,
  );
  const previous = existing.rows[0];
  if (previous) {
    if (hash !== previous.fingerprint)
      throw new ApiError(409, 'IDEMPOTENCY_CONFLICT', 'The key has a different request payload.');
    return previous;
  }

  const { status, data } = await work();
  const body = { data, meta: { correlationId } };
  await db.query('INSERT INTO http_idempotency VALUES ($1,$2,$3,$4,$5,$6,$7,clock_timestamp())', [
    ...identity,
    hash,
    status,
    JSON.stringify(body),
  ]);
  return { status, body };
}

export function sendIdempotent(response: Response, result: IdempotentResponse): void {
  response
    .set('X-Correlation-Id', result.body.meta.correlationId)
    .status(result.status)
    .json(result.body);
}

export type MutationContext = { actorId: string; key: string; correlationId: string };

import { randomUUID } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { uuid, type ListMeta } from '../contracts/http';
import { DomainError } from '../domain/errors';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new ApiError(422, 'VALIDATION_ERROR', 'Request does not match the contract.');
  return result.data;
}

export function correlation(req: Request, res: Response, next: NextFunction): void {
  const supplied = uuid.safeParse(req.get('X-Correlation-Id'));
  res.locals.correlationId = supplied.success ? supplied.data : randomUUID();
  res.set('X-Correlation-Id', res.locals.correlationId);
  next();
}

export function reply(res: Response, status: number, data: unknown, list?: ListMeta): void {
  res.status(status).json({ data, meta: { correlationId: res.locals.correlationId, ...list } });
}

export function errorResponse(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) return next(error);
  let problem: ApiError;
  if (error instanceof ApiError) {
    problem = error;
  } else if (error instanceof DomainError) {
    problem = new ApiError(error.status, error.code, error.message);
  } else if (
    typeof error === 'object' &&
    error &&
    'type' in error &&
    error.type === 'entity.too.large'
  ) {
    problem = new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds the size limit.');
  } else if (
    typeof error === 'object' &&
    error &&
    'type' in error &&
    error.type === 'encoding.unsupported'
  ) {
    problem = new ApiError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'Request content encoding is not supported.',
    );
  } else if (
    typeof error === 'object' &&
    error &&
    'type' in error &&
    error.type === 'entity.parse.failed'
  ) {
    problem = new ApiError(400, 'INVALID_JSON', 'Request body is not valid JSON.');
  } else {
    process.stderr.write(
      JSON.stringify({
        level: 'error',
        code: 'INTERNAL_ERROR',
        correlationId: res.locals.correlationId,
      }) + '\n',
    );
    problem = new ApiError(500, 'INTERNAL_ERROR', 'The request could not be completed.');
  }
  if (problem.code === 'REQUEST_IN_PROGRESS') res.set('Retry-After', '1');
  res.status(problem.status).json({
    error: { code: problem.code, message: problem.message, details: [] },
    correlationId: res.locals.correlationId,
  });
}

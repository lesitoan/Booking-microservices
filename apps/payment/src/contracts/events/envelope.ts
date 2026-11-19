import { z } from 'zod';
import { instant, uuid } from '../http';

export const envelope = z.object({
  messageId: uuid,
  type: z.string().regex(/^[A-Z][A-Za-z]+\.v1$/),
  schemaVersion: z.literal(1),
  producer: z.enum(['booking', 'inventory', 'payment']),
  occurredAt: instant,
  correlationId: uuid,
  causationId: uuid.optional(),
  operationKey: z.string().min(1).max(200),
  deadline: instant.optional(),
  payload: z.record(z.string(), z.unknown()),
  traceparent: z
    .string()
    .regex(/^00-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/)
    .optional(),
});

export type Envelope = z.infer<typeof envelope>;

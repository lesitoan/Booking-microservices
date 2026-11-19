import { z } from 'zod';
import { pagination, uuid } from './http';

export const bookingStates = [
  'PENDING_HOLD',
  'AWAITING_PAYMENT',
  'PAYMENT_PROCESSING',
  'CONFIRMING',
  'CONFIRMED',
  'CANCELLING',
  'CANCELLED',
  'FAILED',
  'REFUND_PENDING',
  'MANUAL_REVIEW',
] as const;
export type BookingState = (typeof bookingStates)[number];

export const createBooking = z.strictObject({ quoteId: uuid });
export const bookingSearch = z.strictObject({
  state: z.enum(bookingStates).optional(),
  ...pagination,
});
export const cancellation = z
  .strictObject({ reason: z.string().trim().min(1).max(255).optional() })
  .default({});
export const adminSagaSearch = z.strictObject({
  state: z
    .enum([
      'WAIT_HOLD',
      'WAIT_CUSTOMER_PAYMENT',
      'WAIT_PAYMENT',
      'WAIT_CONFIRM',
      'COMPENSATING',
      'WAIT_REFUND',
      'COMPLETED',
      'COMPENSATED',
      'FAILED',
      'NEEDS_ATTENTION',
    ])
    .optional(),
  ...pagination,
});
export const adminRecover = z.strictObject({
  expectedVersion: z.number().int().positive(),
  reason: z.string().trim().min(1).max(255),
});

import { z } from 'zod';
import { pagination, stayDate, uuid } from './http';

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
export const accountGateChange = z.strictObject({
  version: z.number().int().min(1).max(2147483647),
  blocked: z.boolean(),
});
export const revenueSearch = z.strictObject({
  fromDate: stayDate,
  toDate: stayDate,
  groupBy: z.enum(['day', 'week', 'month']).default('day'),
}).refine(({ fromDate, toDate }) => {
  const days = (Date.parse(toDate) - Date.parse(fromDate)) / 86400000;
  return days >= 0 && days < 366;
}, { path: ['toDate'], message: 'Choose a range of at most 366 days.' });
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

export const stayAdminViews = ['ARRIVING_TODAY', 'IN_HOUSE', 'DEPARTING_TODAY', 'CANCELLATION_REQUESTS'] as const;
export const stayAdminSearch = z.strictObject({ view: z.enum(stayAdminViews), ...pagination });
export const checkInCode = z.string().regex(/^[2-9A-HJ-NP-Z]{7}$/);
export const adminCheckIn = z.strictObject({
  code: z.string().trim().toUpperCase().pipe(checkInCode),
});
const adminCancellationReason = z.string().trim().min(1).max(255);
export const requestConfirmedCancellation = z.strictObject({
  expectedRefundPercent: z.union([z.literal(80), z.literal(100)]),
  reason: adminCancellationReason.optional(),
});
export const adminCancelConfirmed = z.strictObject({
  refundPercent: z.union([z.literal(0), z.literal(100)]),
  reason: adminCancellationReason,
});
export const adminDecideCancellation = z.discriminatedUnion('decision', [
  z.strictObject({ decision: z.literal('APPROVE'), reason: adminCancellationReason.optional() }),
  z.strictObject({ decision: z.literal('REJECT'), reason: adminCancellationReason }),
]);

// One page of the admin calendar can contain at most 20 rooms × 7 nights.
const maxCalendarBookings = 140;
export const adminCalendarStatusSearch = z.strictObject({
  bookingIds: z.string().min(36).max(maxCalendarBookings * 37 - 1).refine(
    (value) => value.split(',').every((id) => uuid.safeParse(id).success),
    { message: 'Provide comma-separated booking IDs from one calendar page.' },
  ),
});

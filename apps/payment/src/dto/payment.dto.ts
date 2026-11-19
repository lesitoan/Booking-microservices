import { z } from 'zod';
import { uuid, pagination } from '../../../../packages/contracts/http';
const reason = z.string().trim().min(1).max(255);
export const reasonBody = z.strictObject({ reason });
export const reconcileBody = z
  .strictObject({ reason, attemptId: uuid.optional(), receiptId: uuid.optional() })
  .refine((form) => !(form.attemptId && form.receiptId));
export const paymentSearch = z.strictObject({
  ...pagination,
  state: z
    .string()
    .regex(/^[A-Z_]{1,30}$/)
    .optional(),
});

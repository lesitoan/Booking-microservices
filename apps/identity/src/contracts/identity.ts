import { z } from 'zod';
import { pagination } from './http';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(10).max(128);
export const registration = z.strictObject({
  email,
  password,
  displayName: z.string().trim().min(1).max(120),
});
export const credentials = z.strictObject({ email, password });
export const changePassword = z.strictObject({ currentPassword: password, newPassword: password })
  .refine(({ currentPassword, newPassword }) => currentPassword !== newPassword, {
    path: ['newPassword'], message: 'Choose a different password.',
  });
export const emptyBody = z.strictObject({}).default({});
export const accountStates = ['ACTIVE', 'LOCKING', 'LOCKED', 'UNLOCKING'] as const;
export const adminUserSearch = z.strictObject({
  ...pagination,
  q: z.string().trim().min(1).max(120).optional(),
  state: z.enum(accountStates).optional(),
});
export const adminUserUpdate = registration.pick({ email: true, displayName: true }).partial()
  .refine((value) => Object.keys(value).length > 0);
export const adminUserStateChange = z.strictObject({ reason: z.string().trim().min(1).max(255) });
export const serviceTokenRequest = z.strictObject({
  audience: z.enum(['inventory', 'payment']),
  scopes: z.array(z.string()).min(1).max(4),
});

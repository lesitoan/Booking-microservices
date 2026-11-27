import { z } from 'zod';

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
export const serviceTokenRequest = z.strictObject({
  audience: z.enum(['inventory', 'payment']),
  scopes: z.array(z.string()).min(1).max(4),
});

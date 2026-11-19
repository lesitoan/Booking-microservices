import { z } from 'zod';

export const uuid = z.uuid();
export const money = z.string().regex(/^[1-9][0-9]{0,11}$/);
export const stayDate = z.iso.date();
export const instant = z.iso.datetime();
export const pagination = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(20).default(20),
};

export type ListMeta = { page: number; pageSize: number; total: number };
export type ApiErrorBody = {
  error: { code: string; message: string; details: unknown[] };
  correlationId: string;
};

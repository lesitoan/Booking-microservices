import { z } from 'zod';
import { money, stayDate, uuid, pagination } from './http';

const label = (max: number) => z.string().trim().min(1).max(max);
const imageUrls = z.array(z.url({ protocol: /^https$/ }).max(2048)).max(5);
const capacity = z.number().int().min(1).max(10);
const roomSchema = z.strictObject({
  code: label(30),
  description: z.string().trim().max(2000).default(''),
  capacity,
  basePrice: money,
  amenities: z.array(label(120)).max(20).default([]),
  imageUrls: imageUrls.default([]),
});
export const createRoom = roomSchema;
export const updateRoom = z
  .strictObject({
    code: label(30).optional(),
    description: z.string().trim().max(2000).optional(),
    capacity: capacity.optional(),
    basePrice: money.optional(),
    amenities: z.array(label(120)).max(20).optional(),
    imageUrls: imageUrls.optional(),
  })
  .refine((value) => Object.keys(value).length > 0);
export const updateProperty = z
  .strictObject({
    name: label(120).optional(),
    city: label(100).optional(),
    address: label(255).optional(),
    description: z.string().trim().max(2000).optional(),
    imageUrls: imageUrls.optional(),
    acceptingBookings: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0);
export const roomQuote = z.strictObject({
  roomId: uuid,
  checkIn: stayDate,
  checkOut: stayDate,
  guestCount: capacity,
});
export const roomSearch = z
  .strictObject({
    checkIn: stayDate.optional(),
    checkOut: stayDate.optional(),
    guestCount: z.coerce.number().int().min(1).max(10).optional(),
    ...pagination,
  })
  .refine((value) => Boolean(value.checkIn) === Boolean(value.checkOut));
export const adminRoomSearch = z.strictObject({
  includeArchived: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  ...pagination,
});
export const dateRange = z.strictObject({ fromDate: stayDate, toDate: stayDate });
export const updatePrices = dateRange.extend({ amount: money });

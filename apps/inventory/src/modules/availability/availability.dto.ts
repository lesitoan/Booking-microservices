import { z } from 'zod';
import { pagination, stayDate, uuid } from '../../contracts/http';
import { calendarMaxDays } from '../../domain/availability';
import { daysBetween } from '../../domain/catalog';

const calendarRange = z.strictObject({ fromDate: stayDate, toDate: stayDate, ...pagination })
  .refine(value => {
    const days = daysBetween(value.fromDate, value.toDate);
    return Number.isInteger(days) && days >= 1 && days <= calendarMaxDays;
  }, { message: 'Calendar range must contain 1 to 42 nights.', path: ['toDate'] });
export const calendarSearch = calendarRange.safeExtend({ roomId: uuid.optional() });
export type CalendarSearch = z.infer<typeof calendarSearch>;

export const adminCalendarSearch = calendarRange.refine(
  ({ fromDate, toDate }) => daysBetween(fromDate, toDate) <= 7,
  { message: 'The admin calendar can show up to 7 nights per page.', path: ['toDate'] },
);

import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import type { DateRange } from "../api/admin-catalog-api";

export function shiftDay(day: string, offset: number) {
  return format(addDays(parseISO(day), offset), "yyyy-MM-dd");
}

export function rangeDays({ fromDate, toDate }: DateRange) {
  return differenceInCalendarDays(parseISO(toDate), parseISO(fromDate));
}

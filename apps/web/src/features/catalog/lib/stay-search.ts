import { z } from "zod";
export const stayMaxNights = 30;
export const stayAdvanceDays = 365;
const date = z.iso.date("Chọn ngày hợp lệ.");
const stayDatesSchema = z
  .object({
    checkIn: date,
    checkOut: date,
  })
  .refine((v) => v.checkOut > v.checkIn, {
    message: "Ngày trả phải sau ngày nhận.",
    path: ["checkOut"],
  })
  .refine(
    (v) =>
      (Date.parse(v.checkOut) - Date.parse(v.checkIn)) / 86400000 <=
      stayMaxNights,
    { message: "Mỗi kỳ lưu trú tối đa 30 đêm.", path: ["checkOut"] },
  )
  .refine(
    (v) =>
      v.checkIn >= todayInProperty() &&
      (Date.parse(v.checkIn) - Date.parse(todayInProperty())) / 86400000 <=
        stayAdvanceDays,
    {
      message: "Chọn ngày nhận từ hôm nay đến 365 ngày tới.",
      path: ["checkIn"],
    },
  );
export type StayDates = z.infer<typeof stayDatesSchema>;
export const emptyStayDates: StayDates = { checkIn: "", checkOut: "" };
export const maxSearchGuests = 10;
export type RoomFilters = Partial<StayDates> & { guestCount?: number };
const searchGuestCount = z.number().int().min(1).max(maxSearchGuests);

export function parseRoomFilters(params: Pick<URLSearchParams, "get">) {
  const checkIn = params.get("checkIn");
  const checkOut = params.get("checkOut");
  const guestCount = params.get("guestCount");
  const dates =
    checkIn || checkOut
      ? stayDatesSchema.safeParse({ checkIn, checkOut })
      : undefined;
  const guests = guestCount
    ? searchGuestCount.safeParse(Number(guestCount))
    : undefined;
  const filters: RoomFilters = {
    ...(dates?.success ? dates.data : {}),
    ...(guests?.success ? { guestCount: guests.data } : {}),
  };
  return {
    filters,
    invalidDates: dates?.success === false,
    invalidGuests: guests?.success === false,
  };
}

export function roomFilterParams(value: RoomFilters) {
  const params = new URLSearchParams();
  if (value.checkIn && value.checkOut) {
    params.set("checkIn", value.checkIn);
    params.set("checkOut", value.checkOut);
  }
  if (value.guestCount) params.set("guestCount", String(value.guestCount));
  return params;
}

export function stayDateError(dates: StayDates): string | undefined {
  if (!dates.checkIn && !dates.checkOut)
    return "Chọn ngày nhận và ngày trả phòng.";
  if (!dates.checkIn) return "Chọn thêm ngày nhận phòng.";
  if (!dates.checkOut) return "Chọn thêm ngày trả phòng.";
  const result = stayDatesSchema.safeParse(dates);
  return result.success ? undefined : result.error.issues[0]?.message;
}

export function guestOptions(capacity: number) {
  return Array.from({ length: capacity }, (_, index) => ({
    value: String(index + 1),
    label: index + 1 + " khách",
  }));
}
export function todayInProperty() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

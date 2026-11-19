import { z } from "zod";
const date = z.iso.date("Chọn ngày hợp lệ.");
export const staySchema = z
  .object({
    checkIn: date,
    checkOut: date,
    guestCount: z.number().int().min(1).max(20),
  })
  .refine((v) => v.checkOut > v.checkIn, {
    message: "Ngày trả phải sau ngày nhận.",
    path: ["checkOut"],
  })
  .refine(
    (v) => (Date.parse(v.checkOut) - Date.parse(v.checkIn)) / 86400000 <= 30,
    { message: "Mỗi kỳ lưu trú tối đa 30 đêm.", path: ["checkOut"] },
  )
  .refine(
    (v) =>
      v.checkIn >= todayInProperty() &&
      (Date.parse(v.checkIn) - Date.parse(todayInProperty())) / 86400000 <= 365,
    {
      message: "Chọn ngày nhận từ hôm nay đến 365 ngày tới.",
      path: ["checkIn"],
    },
  );
export type StaySearch = z.infer<typeof staySchema>;
export function parseStay(params: Pick<URLSearchParams, "get">) {
  return staySchema.safeParse({
    checkIn: params.get("checkIn"),
    checkOut: params.get("checkOut"),
    guestCount: Number(params.get("guestCount") || 2),
  });
}
export function stayParams(value: StaySearch) {
  return new URLSearchParams({
    checkIn: value.checkIn,
    checkOut: value.checkOut,
    guestCount: String(value.guestCount),
  }).toString();
}
export function todayInProperty() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

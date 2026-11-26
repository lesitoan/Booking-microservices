"use client";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { vi } from "date-fns/locale";
import { Users, X } from "lucide-react";
import type { AvailabilityCalendar } from "../api/availability-api";
import { roomFilterParams } from "@/features/catalog/lib/stay-search";
import { cn } from "@/lib/cn";
export function AvailabilityTable({
  calendar,
}: {
  calendar: AvailabilityCalendar;
}) {
  const dates = (calendar.rooms[0]?.days ?? [])
    .map(({ date }, index) => ({ date, index }))
    .filter(({ date }) => date >= calendar.today);
  return (
    <div
      role="region"
      aria-label="Bảng lịch phòng theo ngày, có thể cuộn ngang"
      tabIndex={0}
      className="max-h-[620px] overflow-auto rounded-xl border border-border-strong bg-surface"
    >
      <table className="w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">
          Trạng thái phòng theo từng đêm, từ{" "}
          {dates[0]?.date ?? calendar.fromDate} đến trước {calendar.toDate}.
          Chọn ô còn trống để xem phòng.
        </caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky top-0 left-0 z-30 min-w-28 border-r border-b border-border-strong bg-background px-3 py-4 text-left font-medium text-muted"
            >
              Ngày lưu trú
            </th>
            {calendar.rooms.map((room) => (
              <th
                key={room.roomId}
                scope="col"
                className="sticky top-0 z-20 min-w-[104px] border-b border-border-strong bg-background px-2 py-3 text-center"
              >
                <Link
                  href={"/rooms/" + room.roomId}
                  className="inline-flex min-h-10 flex-col items-center justify-center gap-1 font-medium hover:text-primary"
                >
                  <span>{room.code}</span>
                  <span className="flex items-center gap-1 text-xs font-normal text-muted">
                    <Users size={12} aria-hidden />
                    {room.capacity} khách
                  </span>
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dates.map(({ date, index }) => (
            <tr key={date} data-calendar-date={date}>
              <th
                scope="row"
                className={cn(
                  "sticky left-0 z-10 whitespace-nowrap border-r border-b border-border-strong bg-surface px-3 py-2 text-left font-normal",
                  date === calendar.today && "bg-primary-light",
                )}
              >
                <span
                  className={cn(
                    "block text-sm",
                    date === calendar.today
                      ? "font-semibold text-primary"
                      : "font-medium",
                  )}
                >
                  {format(parseISO(date), "dd/MM")}
                </span>
                <span className="block text-xs text-muted">
                  {date === calendar.today
                    ? "Hôm nay"
                    : format(parseISO(date), "EEEE", { locale: vi })}
                </span>
              </th>
              {calendar.rooms.map((room) => {
                const status = room.days[index]?.status;
                const withinWindow =
                  (Date.parse(date) - Date.parse(calendar.today)) / 86400000 <=
                  365;
                const available =
                  status === "AVAILABLE" &&
                  withinWindow &&
                  calendar.acceptingBookings;
                const unavailableReason =
                  status === "BOOKED"
                    ? "Phòng đã có khách đặt"
                    : status === "HELD"
                      ? "Phòng đang được giữ"
                      : !withinWindow
                        ? "Chưa mở đặt"
                        : !calendar.acceptingBookings
                          ? "Tạm đóng"
                          : "Không khả dụng";
                const cellClass =
                  "flex min-h-10 min-w-20 items-center justify-center border px-2 text-xs font-medium whitespace-nowrap";
                return (
                  <td
                    key={room.roomId}
                    className="border-b border-border px-1 py-1"
                  >
                    {available ? (
                      <Link
                        href={
                          "/rooms/" +
                          room.roomId +
                          "?" +
                          roomFilterParams({
                            checkIn: date,
                            checkOut: new Date(Date.parse(date) + 86400000)
                              .toISOString()
                              .slice(0, 10),
                          }).toString()
                        }
                        className={cn(
                          cellClass,
                          "border-primary/20 bg-primary-light text-primary transition-colors hover:border-primary hover:bg-primary/15",
                        )}
                        aria-label={
                          "Chọn phòng " +
                          room.code +
                          ", đêm " +
                          format(parseISO(date), "dd/MM/yyyy")
                        }
                        title={room.code + " · " + date + " · Còn trống"}
                      >
                        Còn trống
                      </Link>
                    ) : (
                      <span
                        className={cn(
                          cellClass,
                          status === "HELD"
                            ? "border-warning/20 bg-warning-bg text-warning"
                            : "border-gray-200 bg-gray-200 text-gray-600",
                        )}
                        title={
                          room.code + " · " + date + " · " + unavailableReason
                        }
                      >
                        <X size={16} aria-hidden />
                        <span className="sr-only">{unavailableReason}</span>
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

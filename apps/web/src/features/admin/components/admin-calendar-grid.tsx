import Link from "next/link";
import type { AvailabilityCalendar } from "@/features/availability/api/availability-api";
import type { components } from "@/types/api.generated";
import { cn } from "@/lib/cn";
import { dateLabel } from "@/lib/format";
import type { CalendarStayStatus } from "../api/admin-calendar-api";
import { shortId, statusLabel } from "./admin-ui";

const calendarColors = {
  BOOKED: { label: "Đã đặt", color: "bg-blue-600" },
  UPCOMING: { label: "Đã đặt, chưa đến giờ nhận phòng", color: "bg-blue-600" },
  DUE: {
    label: "Đã đến giờ nhận phòng, chưa check-in",
    color: "bg-orange-600",
  },
  IN_HOUSE: { label: "Đang lưu trú", color: "bg-emerald-700" },
  CHECKED_OUT: { label: "Đã trả phòng", color: "bg-slate-500" },
  HELD: { label: "Giữ tạm", color: "bg-amber-400" },
} as const;

type Calendar =
  | AvailabilityCalendar
  | components["schemas"]["inventory_AdminAvailabilityCalendar"];

export function AdminCalendarGrid({
  calendar,
  bookingStatuses,
  onRoom,
}: {
  calendar: Calendar;
  bookingStatuses?: ReadonlyMap<string, CalendarStayStatus>;
  onRoom?: (room: AvailabilityCalendar["rooms"][number]) => void;
}) {
  const days = calendar.rooms[0]?.days ?? [];
  if (!days.length)
    return <p className="py-8 text-sm text-muted">Chưa có phòng đang mở.</p>;
  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-[#dce5f2]">
        <table className="w-full border-collapse text-center text-sm">
          <thead className="bg-[#edf2fa]">
            <tr>
              <th scope="col" className="px-3 py-2.5">
                Phòng
              </th>
              {days.map(({ date }) => (
                <th
                  scope="col"
                  key={date}
                  className="min-w-11 border-l border-[#dce5f2] px-2 py-2.5 text-xs font-semibold whitespace-nowrap"
                >
                  {dateLabel(date).slice(0, 5)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {calendar.rooms.map((room) => (
              <tr
                key={room.roomId}
                className="border-t border-[#dce5f2] bg-surface"
              >
                <th
                  scope="row"
                  className="px-3 py-2 text-xs font-semibold whitespace-nowrap"
                >
                  {onRoom ? (
                    <button
                      type="button"
                      onClick={() => onRoom(room)}
                      className="min-h-8 text-primary underline-offset-4 hover:underline"
                    >
                      {room.code}
                    </button>
                  ) : (
                    room.code
                  )}
                </th>
                {room.days.map((day, index) => {
                  const { date, status } = day;
                  const bookingId = "bookingId" in day ? day.bookingId : null;
                  const displayStatus =
                    status === "BOOKED" && bookingId
                      ? (bookingStatuses?.get(bookingId) ?? status)
                      : status;
                  const display =
                    displayStatus === "AVAILABLE"
                      ? undefined
                      : calendarColors[displayStatus];
                  const label = display?.label ?? statusLabel(status);
                  const detail = bookingId
                    ? label + " · Đơn " + shortId(bookingId)
                    : label;
                  const bar = cn("block h-4 w-full rounded-md", display?.color);
                  return (
                    <td key={date} className="border-l border-[#dce5f2] p-2">
                      {bookingId && display ? (
                        <div className="relative">
                          <Link
                            href={"/admin/bookings/by-booking/" + bookingId}
                            aria-label={
                              detail +
                              " · " +
                              room.code +
                              " · " +
                              dateLabel(date)
                            }
                            className={cn(
                              "group focus-visible:outline-2 focus-visible:outline-offset-2",
                              bar,
                            )}
                            prefetch={false}
                          >
                            <span
                              aria-hidden
                              className={cn(
                                "pointer-events-none absolute bottom-full z-20 mb-1 hidden w-max max-w-[15rem] bg-slate-900 px-2 py-1 text-left text-xs text-white shadow-sm group-hover:block group-focus-visible:block",
                                index >= days.length - 2 ? "right-0" : "left-0",
                              )}
                            >
                              {detail}
                            </span>
                          </Link>
                        </div>
                      ) : (
                        <span title={label} className={bar}>
                          <span className="sr-only">{label}</span>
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
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#41516a]">
        {(bookingStatuses
          ? (["UPCOMING", "DUE", "IN_HOUSE", "CHECKED_OUT", "HELD"] as const)
          : (["BOOKED", "HELD"] as const)
        ).map((status) => (
          <span key={status} className="flex items-center gap-2">
            <span
              className={cn("size-2.5", calendarColors[status].color)}
              aria-hidden
            />
            {calendarColors[status].label}
          </span>
        ))}
      </div>
    </>
  );
}

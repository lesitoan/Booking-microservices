import type { AvailabilityCalendar } from "@/features/availability/api/availability-api";
import { cn } from "@/lib/cn";
import { dateLabel } from "@/lib/format";
import { statusLabel } from "./admin-ui";

export function AdminCalendarGrid({
  calendar,
  onRoom,
}: {
  calendar: AvailabilityCalendar;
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
                {room.days.map(({ date, status }) => (
                  <td key={date} className="border-l border-[#dce5f2] p-2">
                    <span
                      title={statusLabel(status)}
                      className={cn(
                        "block h-4 w-full rounded-md",
                        status === "BOOKED" && "bg-blue-600",
                        status === "HELD" && "bg-amber-400",
                      )}
                    >
                      <span className="sr-only">{statusLabel(status)}</span>
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#41516a]">
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-blue-600" aria-hidden />
          Đã đặt
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-amber-400" aria-hidden />
          Giữ tạm
        </span>
      </div>
    </>
  );
}

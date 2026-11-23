"use client";
import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog } from "@/components/ui/dialog";
import { Pagination } from "@/components/ui/pagination";
import {
  useAvailabilityCalendarQuery,
  type AvailabilityCalendar,
} from "@/features/availability/api/availability-api";
import { todayInProperty } from "@/features/catalog/lib/stay-search";
import { dateLabel, instantLabel } from "@/lib/format";
import {
  useAdminRoomCalendarQuery,
  type DateRange,
} from "../api/admin-catalog-api";
import { AdminCalendarGrid } from "../components/admin-calendar-grid";
import {
  AdminData,
  AdminHeading,
  AdminStatus,
  AdminTable,
  Field,
  shortId,
} from "../components/admin-ui";
import { shiftDay } from "../lib/admin-dates";

function RoomSchedule({
  room,
  range,
}: {
  room: AvailabilityCalendar["rooms"][number];
  range: DateRange;
}) {
  const query = useAdminRoomCalendarQuery({ id: room.roomId, ...range });
  return (
    <AdminData
      data={query.currentData}
      error={query.error}
      retry={query.refetch}
    >
      {({ reservations }) =>
        reservations.length ? (
          <AdminTable
            columns={[
              "Đơn",
              "Nhận phòng",
              "Trả phòng",
              "Trạng thái",
              "Hạn giữ",
            ]}
          >
            {reservations.map((row) => (
              <tr key={row.reservationId}>
                <td>
                  <Link
                    href={"/admin/bookings/by-booking/" + row.bookingId}
                    className="font-semibold text-primary hover:underline"
                  >
                    {shortId(row.bookingId)}
                  </Link>
                </td>
                <td className="whitespace-nowrap">{dateLabel(row.checkIn)}</td>
                <td className="whitespace-nowrap">{dateLabel(row.checkOut)}</td>
                <td>
                  <AdminStatus state={row.state} />
                </td>
                <td className="whitespace-nowrap">
                  {row.state === "HELD" ? instantLabel(row.expiresAt) : "—"}
                </td>
              </tr>
            ))}
          </AdminTable>
        ) : (
          <p className="py-4 text-sm text-muted">
            Phòng chưa có lượt giữ hoặc đặt trong khoảng này.
          </p>
        )
      }
    </AdminData>
  );
}

export function AdminCalendar() {
  const [fromDate, setFromDate] = useState(todayInProperty);
  const [page, setPage] = useState(1);
  const [room, setRoom] = useState<
    AvailabilityCalendar["rooms"][number] | null
  >(null);
  const toDate = shiftDay(fromDate, 7);
  const query = useAvailabilityCalendarQuery(
    { fromDate, toDate, page, pageSize: 12 },
    {
      pollingInterval: 30000,
      skipPollingIfUnfocused: true,
    },
  );

  function showDate(value: string) {
    if (!value) return;
    setFromDate(value);
    setPage(1);
    setRoom(null);
  }

  return (
    <>
      <AdminHeading
        title="Lịch phòng"
        description="Chọn mã phòng để xem lượt giữ và đặt phòng trong tuần."
      />
      <Card className="space-y-4 border-[#dfe7f3]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Field label="Từ ngày">
            <Input
              type="date"
              value={fromDate}
              onChange={(event) => showDate(event.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              size="icon"
              aria-label="Tuần trước"
              onClick={() => showDate(shiftDay(fromDate, -7))}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button onClick={() => showDate(todayInProperty())}>Hôm nay</Button>
            <Button
              size="icon"
              aria-label="Tuần sau"
              onClick={() => showDate(toDate)}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        </div>
        <AdminData
          data={query.currentData}
          error={query.error}
          retry={query.refetch}
        >
          {({ data, meta }) => (
            <div className="space-y-4">
              <AdminCalendarGrid calendar={data} onRoom={setRoom} />
              <Pagination
                {...meta}
                onChange={setPage}
                label="Phân trang lịch phòng"
              />
            </div>
          )}
        </AdminData>
      </Card>
      <Dialog
        open={room !== null}
        onOpenChange={(open) => {
          if (!open) setRoom(null);
        }}
        size="wide"
        title={room ? "Lịch phòng " + room.code : "Lịch phòng"}
        description={
          dateLabel(fromDate) + " – " + dateLabel(shiftDay(toDate, -1))
        }
      >
        {room && <RoomSchedule room={room} range={{ fromDate, toDate }} />}
      </Dialog>
    </>
  );
}

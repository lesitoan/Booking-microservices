import type { Booking } from "../api/bookings-api";
import { Card } from "@/components/ui/card";
import { dateLabel, instantLabel, money } from "@/lib/format";
export function BookingSummary({ booking }: { booking: Booking }) {
  const value = booking.snapshot;
  return (
    <Card className="space-y-5">
      <h2 className="text-lg font-semibold">Chi tiết kỳ lưu trú</h2>
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Phòng</dt>
          <dd className="font-medium">
            {value.roomCode ?? "Chưa lưu mã phòng"}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Nhận phòng</dt>
          <dd>
            {booking.scheduledCheckInAt
              ? instantLabel(booking.scheduledCheckInAt)
              : dateLabel(value.checkIn)}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Trả phòng</dt>
          <dd>
            {booking.scheduledCheckOutAt
              ? instantLabel(booking.scheduledCheckOutAt)
              : dateLabel(value.checkOut)}
          </dd>
        </div>
        {booking.checkedInAt && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Đã nhận phòng lúc</dt>
            <dd>{instantLabel(booking.checkedInAt)}</dd>
          </div>
        )}
        {booking.checkedOutAt && (
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Đã trả phòng lúc</dt>
            <dd>{instantLabel(booking.checkedOutAt)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Số khách</dt>
          <dd>
            {value.guestCount} khách · {value.nights} đêm
          </dd>
        </div>
      </dl>
      <div className="space-y-2 border-t border-border pt-4">
        {value.nightlyPrices.map((price) => (
          <div key={price.date} className="flex justify-between gap-3 text-sm">
            <span className="text-muted">{dateLabel(price.date)}</span>
            <span className="whitespace-nowrap tabular-nums">
              {money(price.amount)}
            </span>
          </div>
        ))}
      </div>
      <div className="flex justify-between gap-3 border-t border-border pt-4 font-semibold">
        <span>Tổng cộng</span>
        <span className="whitespace-nowrap text-lg tabular-nums">
          {money(value.totalAmount)}
        </span>
      </div>
    </Card>
  );
}

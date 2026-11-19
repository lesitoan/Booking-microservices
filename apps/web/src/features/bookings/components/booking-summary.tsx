import type { Booking } from "../api/bookings-api";
import { Card } from "@/components/ui/card";
import { dateLabel, money } from "@/lib/format";
export function BookingSummary({ booking }: { booking: Booking }) {
  const value = booking.snapshot;
  return (
    <Card className="space-y-5">
      <h2 className="text-lg font-semibold">Chi tiết kỳ lưu trú</h2>
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Nhận phòng</dt>
          <dd>{dateLabel(value.checkIn)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Trả phòng</dt>
          <dd>{dateLabel(value.checkOut)}</dd>
        </div>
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

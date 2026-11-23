"use client";
import Link from "next/link";
import { useState } from "react";
import {
  BedDouble,
  CalendarDays,
  ChevronRight,
  CircleAlert,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAvailabilityCalendarQuery } from "@/features/availability/api/availability-api";
import { todayInProperty } from "@/features/catalog/lib/stay-search";
import { dateConfig } from "@/lib/config/date";
import { dateLabel } from "@/lib/format";
import { useAdminRoomsQuery } from "../api/admin-catalog-api";
import {
  useAdminRefundsQuery,
  useAdminReviewsQuery,
  useAdminSagasQuery,
} from "../api/admin-operations-api";
import {
  AdminData,
  AdminHeading,
  AdminStatus,
  AdminTable,
  reasonLabel,
  shortId,
} from "../components/admin-ui";
import { AdminCalendarGrid } from "../components/admin-calendar-grid";
import { shiftDay } from "../lib/admin-dates";

function Summary({
  label,
  value,
  href,
  icon: Icon,
  colors,
}: {
  label: string;
  value: string | number;
  href: string;
  icon: LucideIcon;
  colors: string;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-26 items-center gap-4 rounded-2xl border border-[#dfe7f3] bg-surface p-4 transition-colors hover:border-primary/40 sm:p-5"
    >
      <span
        className={
          "grid size-11 shrink-0 place-items-center rounded-xl " + colors
        }
      >
        <Icon size={22} aria-hidden />
      </span>
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="mt-1 block text-2xl font-bold tabular-nums">
          {value}
        </span>
      </span>
    </Link>
  );
}

export function AdminDashboard() {
  const [today] = useState(todayInProperty);
  const active = useAdminRoomsQuery({
    page: 1,
    pageSize: 1,
    includeArchived: false,
  });
  const all = useAdminRoomsQuery({
    page: 1,
    pageSize: 1,
    includeArchived: true,
  });
  const reviews = useAdminReviewsQuery({ page: 1, pageSize: 5, state: "OPEN" });
  const refunds = useAdminRefundsQuery({
    page: 1,
    pageSize: 5,
    state: "PENDING",
  });
  const sagas = useAdminSagasQuery({
    page: 1,
    pageSize: 5,
    state: "NEEDS_ATTENTION",
  });
  const calendar = useAvailabilityCalendarQuery({
    fromDate: today,
    toDate: shiftDay(today, 4),
    page: 1,
    pageSize: 4,
  });
  const work = [
    ...(reviews.data?.data ?? []).map((review) => ({
      id: review.reviewId,
      label: "GD " + shortId(review.receiptId),
      content: reasonLabel(review.reason),
      state: review.state,
      href: "/admin/payments/receipts/" + review.receiptId,
      time: review.createdAt,
    })),
    ...(refunds.data?.data ?? []).map((refund) => ({
      id: refund.refundId,
      label: "HT " + shortId(refund.refundId),
      content: "Hoàn tiền",
      state: refund.state,
      href: "/admin/payments/refunds/" + refund.refundId,
      time: refund.updatedAt,
    })),
    ...(sagas.data?.data ?? []).map((saga) => ({
      id: saga.sagaId,
      label: "Đơn " + shortId(saga.bookingId),
      content: saga.reasonCode ? reasonLabel(saga.reasonCode) : "Xử lý đơn đặt",
      state: saga.state,
      href: "/admin/bookings/" + saga.sagaId,
      time: saga.updatedAt,
    })),
  ]
    .sort((a, b) => b.time.localeCompare(a.time))
    .slice(0, 6);
  const activityError = reviews.error || refunds.error || sagas.error;
  const activityReady = !!(reviews.data && refunds.data && sagas.data);
  const roomsError = active.error || all.error;

  return (
    <>
      <AdminHeading
        title="Tổng quan"
        description={new Intl.DateTimeFormat("vi-VN", {
          dateStyle: "full",
          timeZone: dateConfig.timezone,
        }).format(new Date(today + "T12:00:00Z"))}
        action={
          <Button asChild variant="primary">
            <Link href="/admin/calendar">
              <CalendarDays aria-hidden />
              Xem lịch phòng
            </Link>
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Summary
          label="Phòng đang mở"
          value={
            active.data && all.data
              ? active.data.meta.total + " / " + all.data.meta.total
              : "—"
          }
          href="/admin/rooms"
          icon={BedDouble}
          colors="bg-primary-light text-primary"
        />
        <Summary
          label="Giao dịch cần kiểm tra"
          value={reviews.data?.meta.total ?? "—"}
          href="/admin/payments"
          icon={CircleAlert}
          colors="bg-warning-bg text-warning"
        />
        <Summary
          label="Hoàn tiền chờ kết quả"
          value={refunds.data?.meta.total ?? "—"}
          href="/admin/payments/refunds"
          icon={RotateCcw}
          colors="bg-success-bg text-success"
        />
      </div>
      {roomsError ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
          <span role="status">Chưa tải được thống kê phòng.</span>
          <Button
            size="sm"
            onClick={() => {
              void active.refetch();
              void all.refetch();
            }}
          >
            Tải lại
          </Button>
        </div>
      ) : null}
      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="min-w-0 border-[#dfe7f3]">
          <h2 className="mb-4 text-xl font-semibold tracking-tight">
            Việc cần xử lý
          </h2>
          <AdminData
            data={activityReady || work.length ? work : undefined}
            error={activityError}
            retry={() =>
              Promise.all([
                reviews.refetch(),
                refunds.refetch(),
                sagas.refetch(),
              ])
            }
          >
            {(items) =>
              items.length ? (
                <AdminTable columns={["Mã", "Nội dung", "Trạng thái"]}>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <Link
                          href={item.href}
                          className="whitespace-nowrap font-semibold text-primary hover:underline"
                        >
                          {item.label}
                        </Link>
                      </td>
                      <td>{item.content}</td>
                      <td>
                        <AdminStatus state={item.state} />
                      </td>
                    </tr>
                  ))}
                </AdminTable>
              ) : (
                <p className="py-6 text-sm text-muted">
                  Chưa có việc cần xử lý.
                </p>
              )
            }
          </AdminData>
        </Card>
        <Card className="min-w-0 border-[#dfe7f3]">
          <h2 className="text-xl font-semibold tracking-tight">Lịch phòng</h2>
          <p className="mt-1 mb-4 text-sm text-muted">
            {dateLabel(today).slice(0, 5)} –{" "}
            {dateLabel(shiftDay(today, 3)).slice(0, 5)}
          </p>
          <AdminData
            data={calendar.data?.data}
            error={calendar.error}
            retry={calendar.refetch}
          >
            {(value) => <AdminCalendarGrid calendar={value} />}
          </AdminData>
          <Link
            href="/admin/calendar"
            className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Xem lịch đầy đủ <ChevronRight size={16} aria-hidden />
          </Link>
        </Card>
      </div>
    </>
  );
}

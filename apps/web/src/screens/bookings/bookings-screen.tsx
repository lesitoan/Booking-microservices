"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useBookingsQuery } from "@/features/bookings/api/bookings-api";
import { bookingLabels, statusTone } from "@/features/bookings/lib/status";
import { SessionGate } from "@/features/auth/components/session-gate";
import { Loading, Empty, QueryError } from "@/components/feedback/query-state";
import { Pagination } from "@/components/ui/pagination";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { dateLabel, money } from "@/lib/format";
export function BookingsScreen() {
  return (
    <SessionGate role="CUSTOMER">
      <BookingsList />
    </SessionGate>
  );
}
function BookingsList() {
  const params = useSearchParams();
  const router = useRouter();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const state = params.get("state") || "";
  const validState = Object.hasOwn(bookingLabels, state) ? state : undefined;
  const query = useBookingsQuery(
    { page, state: validState },
    { refetchOnMountOrArgChange: true },
  );
  const move = (p: number, s = state) =>
    router.push(
      "/bookings?" +
        new URLSearchParams({
          page: String(p),
          ...(s ? { state: s } : {}),
        }).toString(),
    );
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-primary">KỲ NGHỈ CỦA BẠN</p>
          <h1 className="mt-2 text-2xl font-semibold">Đặt phòng của tôi</h1>
        </div>
        <div className="w-56">
          <label className="mb-2 block w-fit text-sm" htmlFor="booking-filter">
            Trạng thái
          </label>
          <Select
            id="booking-filter"
            label="Lọc trạng thái"
            value={validState || "ALL"}
            onValueChange={(s) => move(1, s === "ALL" ? "" : s)}
            options={[
              { value: "ALL", label: "Tất cả trạng thái" },
              ...Object.entries(bookingLabels).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          />
        </div>
      </header>
      {query.isFetching ? (
        <Loading />
      ) : query.error ? (
        <QueryError error={query.error} retry={query.refetch} />
      ) : !query.data?.data.length ? (
        <Empty title="Chưa có đặt phòng phù hợp">
          <Link href="/" className={buttonVariants({ variant: "primary" })}>
            Khám phá phòng
          </Link>
        </Empty>
      ) : (
        <div className="space-y-4">
          {query.data.data.map((booking) => (
            <Card
              key={booking.bookingId}
              className="flex flex-wrap items-center justify-between gap-5"
            >
              <div className="space-y-3">
                <Badge tone={statusTone(booking.state)}>
                  {bookingLabels[booking.state]}
                </Badge>
                <h2 className="font-medium">
                  {dateLabel(booking.snapshot.checkIn)} —{" "}
                  {dateLabel(booking.snapshot.checkOut)}
                </h2>
                <p className="text-sm text-muted">
                  {booking.snapshot.guestCount} khách ·{" "}
                  {booking.snapshot.nights} đêm
                </p>
                <p className="text-lg font-semibold">
                  {money(booking.snapshot.totalAmount)}
                </p>
              </div>
              <Link
                href={"/bookings/" + booking.bookingId}
                className={buttonVariants()}
              >
                Xem đặt phòng
              </Link>
            </Card>
          ))}
        </div>
      )}
      {query.data && (
        <Pagination
          page={page}
          pageSize={query.data.meta.pageSize}
          total={query.data.meta.total}
          onChange={move}
          label="Phân trang đặt phòng"
        />
      )}
    </main>
  );
}

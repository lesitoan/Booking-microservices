"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useBookingFeedInfiniteQuery } from "@/features/bookings/api/bookings-api";
import { bookingLabels, statusTone } from "@/features/bookings/lib/status";
import { SessionGate } from "@/features/auth/components/session-gate";
import { Loading, Empty, QueryError } from "@/components/feedback/query-state";
import { Card } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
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
  const state = params.get("state") || "";
  const validState = Object.hasOwn(bookingLabels, state) ? state : undefined;
  const query = useBookingFeedInfiniteQuery(
    { state: validState },
    { refetchOnMountOrArgChange: true },
  );
  const feed = query.currentData;
  const bookings = [
    ...new Map(
      feed?.pages.flatMap(({ data }) =>
        data.map((booking) => [booking.bookingId, booking] as const),
      ),
    ).values(),
  ];
  const total = feed?.pages.at(-1)?.meta.total ?? 0;
  const setFilter = (state: string) =>
    router.push(
      state === "ALL"
        ? "/bookings"
        : "/bookings?" + new URLSearchParams({ state }).toString(),
    );
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Đặt phòng của tôi</h1>
        <div className="w-full sm:w-56">
          <label className="mb-2 block w-fit text-sm" htmlFor="booking-filter">
            Trạng thái
          </label>
          <Select
            id="booking-filter"
            label="Lọc trạng thái"
            value={validState || "ALL"}
            onValueChange={setFilter}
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
      {!feed && query.error ? (
        <QueryError error={query.error} retry={query.refetch} />
      ) : !feed ? (
        <Loading />
      ) : !bookings.length ? (
        <Empty title="Chưa có đặt phòng phù hợp">
          <Link href="/" className={buttonVariants({ variant: "primary" })}>
            Khám phá phòng
          </Link>
        </Empty>
      ) : (
        <div
          id="danh-sach-dat-phong"
          aria-busy={query.isFetching}
          className="space-y-4"
        >
          {bookings.map((booking) => (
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
      {feed && query.error && (
        <QueryError
          error={query.error}
          retry={
            query.isFetchNextPageError ? query.fetchNextPage : query.refetch
          }
        />
      )}
      {bookings.length > 0 && (
        <div className="flex flex-col items-center gap-2">
          <p role="status" className="text-sm text-muted">
            Đang hiển thị {bookings.length} / {total} đơn đặt phòng
          </p>
          {query.hasNextPage && (
            <Button
              variant="ghost"
              className="text-primary underline underline-offset-4"
              loading={query.isFetchingNextPage}
              disabled={query.isFetching}
              onClick={() => void query.fetchNextPage()}
              aria-controls="danh-sach-dat-phong"
            >
              {query.isFetchingNextPage ? "Đang tải thêm…" : "Xem thêm"}
            </Button>
          )}
        </div>
      )}
    </main>
  );
}

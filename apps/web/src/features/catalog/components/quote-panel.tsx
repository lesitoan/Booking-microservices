"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { useQuoteMutation, type Room } from "../api/catalog-api";
import { StaySearchForm } from "./stay-search-form";
import type { StaySearch } from "../lib/stay-search";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { useCreateBookingMutation } from "@/features/bookings/api/bookings-api";
import { useIdempotentAction } from "@/hooks/use-idempotent-action";
import { useCountdown } from "@/hooks/use-countdown";
import { Card } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { ApiError } from "@/components/feedback/api-error";
import { dateLabel, money } from "@/lib/format";
export function QuotePanel({
  room,
  initialStay,
  acceptingBookings,
}: {
  room: Room;
  initialStay?: StaySearch;
  acceptingBookings: boolean;
}) {
  const auth = useAuth();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [getQuote, quote] = useQuoteMutation();
  const [create, booking] = useCreateBookingMutation();
  const [reserving, startTransition] = useTransition();
  const once = useIdempotentAction("create-booking:" + room.id);
  const countdown = useCountdown(quote.data?.expiresAt);
  const value = quote.data;
  const submit = async (stay: StaySearch) => {
    try {
      await getQuote({ ...stay, roomId: room.id }).unwrap();
    } catch {}
  };
  const reserve = () => {
    if (!value || reserving) return;
    startTransition(async () => {
      try {
        const accepted = await once({ quoteId: value.quoteId }, (key) =>
          create({ quoteId: value.quoteId, key }).unwrap(),
        );
        startTransition(() => router.push("/bookings/" + accepted.bookingId));
      } catch {}
    });
  };
  return (
    <Card className="space-y-5 lg:sticky lg:top-6">
      <h2 className="text-xl font-semibold">Chọn kỳ lưu trú</h2>
      {!acceptingBookings && (
        <p className="text-sm text-warning">
          Cơ sở đang tạm ngừng nhận đặt phòng mới.
        </p>
      )}
      {auth.user?.role === "CUSTOMER" ? (
        <>
          <div className="[&_form]:!grid-cols-1 [&_button[type=submit]]:!mt-0">
            <StaySearchForm
              value={initialStay}
              capacity={room.capacity}
              onSubmit={submit}
              busy={quote.isLoading || reserving}
              label="Lấy báo giá"
            />
          </div>
          <ApiError error={quote.error} />
          {value && (
            <section className="space-y-4 border-t border-border pt-5">
              <h3 className="font-medium">
                Báo giá cho {dateLabel(value.checkIn)} —{" "}
                {dateLabel(value.checkOut)}
              </h3>
              <p className="text-xs text-muted">
                {value.guestCount} khách · {value.nights} đêm
              </p>
              <dl className="max-h-48 space-y-2 overflow-auto">
                {value.nightlyPrices.map((night) => (
                  <div
                    className="flex justify-between gap-3 text-sm"
                    key={night.date}
                  >
                    <dt>{dateLabel(night.date)}</dt>
                    <dd className="whitespace-nowrap tabular-nums">
                      {money(night.amount)}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="flex justify-between gap-3 border-t border-border pt-4 font-semibold">
                <span>Tổng cộng</span>
                <span className="whitespace-nowrap text-lg tabular-nums">
                  {money(value.totalAmount)}
                </span>
              </div>
              <p role="status" className="text-xs text-muted">
                {countdown?.remaining === 0
                  ? "Báo giá đã hết hạn. Lấy báo giá mới để tiếp tục."
                  : "Báo giá còn hiệu lực " + (countdown?.label || "...")}
              </p>
              <p className="text-xs text-muted">
                Báo giá chưa giữ phòng. Yêu cầu đặt sẽ được máy chủ kiểm tra và
                xử lý.
              </p>
              <ApiError error={booking.error} />
              <Button
                variant="primary"
                className="w-full"
                loading={reserving}
                disabled={
                  !acceptingBookings || !countdown?.remaining || quote.isLoading
                }
                onClick={reserve}
              >
                {reserving ? "Đang gửi yêu cầu đặt phòng..." : "Đặt phòng ngay"}
              </Button>
            </section>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            Chọn tài khoản khách để lấy báo giá theo ngày và yêu cầu giữ phòng.
          </p>
          {!auth.user && (
            <Link
              href={
                "/login?returnTo=" +
                encodeURIComponent(path + "?" + params.toString())
              }
              className={buttonVariants({ variant: "primary" })}
            >
              Đăng nhập để đặt phòng
            </Link>
          )}
        </>
      )}
    </Card>
  );
}

"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { useQuoteMutation, type Room } from "../api/catalog-api";
import { RoomStayCalendar, useRoomStayCalendar } from "./room-stay-calendar";
import {
  emptyStayDates,
  guestOptions,
  roomFilterParams,
  stayDateError,
  type RoomFilters,
} from "../lib/stay-search";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { useCreateBookingMutation } from "@/features/bookings/api/bookings-api";
import { useIdempotentAction } from "@/hooks/use-idempotent-action";
import { useCountdown } from "@/hooks/use-countdown";
import { Card } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { ApiError } from "@/components/feedback/api-error";
import { dateLabel, money } from "@/lib/format";
export function QuotePanel({
  room,
  initialFilters,
  acceptingBookings,
}: {
  room: Room;
  initialFilters: RoomFilters;
  acceptingBookings: boolean;
}) {
  const auth = useAuth();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [getQuote, quote] = useQuoteMutation();
  const [create, booking] = useCreateBookingMutation();
  const [reserving, startTransition] = useTransition();
  const [dates, setDates] = useState({
    checkIn: initialFilters.checkIn ?? emptyStayDates.checkIn,
    checkOut: initialFilters.checkOut ?? emptyStayDates.checkOut,
  });
  const calendar = useRoomStayCalendar(room.id, dates);
  const [guests, setGuests] = useState(() =>
    initialFilters.guestCount && initialFilters.guestCount <= room.capacity
      ? initialFilters.guestCount
      : undefined,
  );
  const [dateError, setDateError] = useState<string | undefined>();
  const [guestAction, setGuestAction] = useState<"quote" | "edit" | null>(null);
  const [draftGuests, setDraftGuests] = useState("");
  const once = useIdempotentAction("create-booking:" + room.id);
  const countdown = useCountdown(quote.data?.expiresAt);
  const value = quote.data;
  const busy = quote.isLoading || reserving;
  const canQuote =
    acceptingBookings && calendar.rangeAvailable && !calendar.error;
  const returnParams = new URLSearchParams(params.toString());
  returnParams.delete("checkIn");
  returnParams.delete("checkOut");
  for (const [key, value] of roomFilterParams(dates))
    returnParams.set(key, value);

  async function requestQuote(guestCount: number) {
    if (!canQuote) return;
    booking.reset();
    try {
      await getQuote({ ...dates, guestCount, roomId: room.id }).unwrap();
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "status" in error &&
        error.status === 409
      ) {
        calendar.refresh();
      }
    }
  }

  function openGuests(action: "quote" | "edit") {
    setDraftGuests(guests ? String(guests) : "");
    setGuestAction(action);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canQuote) return;
    const error = stayDateError(dates);
    setDateError(error);
    if (error) return;
    if (guests) void requestQuote(guests);
    else openGuests("quote");
  }

  function confirmGuests() {
    const count = Number(draftGuests);
    if (!Number.isInteger(count) || count < 1 || count > room.capacity) return;
    setGuests(count);
    setGuestAction(null);
    if (guestAction === "quote") void requestQuote(count);
    else if (guests !== count) quote.reset();
  }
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
      <RoomStayCalendar
        calendar={calendar}
        dates={dates}
        disabled={busy}
        onChange={(next) => {
          setDates(next);
          setDateError(undefined);
          quote.reset();
        }}
      />
      {dates.checkOut && !calendar.rangeAvailable && !calendar.error && (
        <p role="status" className="text-sm text-warning">
          {calendar.rangeLoading
            ? "Đang kiểm tra các đêm đã chọn..."
            : "Phòng không còn trống trong khoảng ngày đã chọn."}
        </p>
      )}
      {auth.user?.role === "CUSTOMER" ? (
        <>
          <form className="space-y-3" onSubmit={submit}>
            {dateError && (
              <p role="alert" className="text-sm text-danger">
                {dateError}
              </p>
            )}
            {guests && (
              <div className="flex items-center gap-2 text-sm text-muted">
                <span>{guests} khách</span>
                <button
                  type="button"
                  aria-label="Sửa số khách lưu trú"
                  className="text-primary underline underline-offset-2 disabled:opacity-50"
                  disabled={busy}
                  onClick={() => openGuests("edit")}
                >
                  Sửa
                </button>
              </div>
            )}
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={!canQuote || reserving}
              loading={quote.isLoading}
            >
              Lấy báo giá
            </Button>
          </form>
          <Dialog
            open={guestAction !== null}
            onOpenChange={(open) => {
              if (!open) setGuestAction(null);
            }}
            title="Số khách lưu trú"
            description={
              "Phòng này dành cho tối đa " + room.capacity + " khách."
            }
          >
            <Select
              label="Số khách lưu trú"
              placeholder="Chọn số khách"
              value={draftGuests}
              onValueChange={setDraftGuests}
              options={guestOptions(room.capacity)}
            />
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button onClick={() => setGuestAction(null)}>Quay lại</Button>
              <Button
                variant="primary"
                disabled={
                  !draftGuests || (guestAction === "quote" && !canQuote)
                }
                onClick={confirmGuests}
              >
                {guestAction === "quote" ? "Lấy báo giá" : "Lưu số khách"}
              </Button>
            </div>
          </Dialog>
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
                encodeURIComponent(path + "?" + returnParams.toString())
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

"use client";

import { useState, type FormEvent } from "react";
import { ApiError } from "@/components/feedback/api-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { useIdempotentAction } from "@/hooks/use-idempotent-action";
import { instantLabel, money } from "@/lib/format";
import {
  useRequestBookingCancellationMutation,
  type BookingDetail,
} from "../api/bookings-api";
import { CancellationStatus } from "./cancellation-status";

export function BookingCancellation({ booking }: { booking: BookingDetail }) {
  const [requestCancellation, mutation] =
    useRequestBookingCancellationMutation();
  const once = useIdempotentAction(
    "confirmed-cancellation:" + booking.bookingId,
  );
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const preview = booking.stay?.customerRefund;
  const request = booking.stay?.cancellation;
  const confirmedBeforeArrival =
    booking.state === "CONFIRMED" && !booking.checkedInAt;
  if (!request && !confirmedBeforeArrival) return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || mutation.isLoading) return;
    const body = {
      expectedRefundPercent: preview.percent,
      reason: reason.trim() || undefined,
    };
    try {
      await once(body, (key) =>
        requestCancellation({ id: booking.bookingId, key, ...body }).unwrap(),
      );
      setOpen(false);
      setReason("");
    } catch {
      // The updated preview and API error are displayed in the dialog.
    }
  }

  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">Hủy đơn đặt phòng</h2>
      {request && <CancellationStatus value={request} />}
      {preview ? (
        <>
          <p className="text-sm text-muted">
            Hủy toàn bộ kỳ lưu trú của đơn này. Số tiền hoàn nếu được duyệt là{" "}
            <strong className="text-foreground">
              {money(preview.amount)} ({preview.percent}%)
            </strong>
            .
          </p>
          <div className="flex justify-end">
            <Button
              variant="outline"
              onClick={() => {
                mutation.reset();
                setOpen(true);
              }}
            >
              Gửi yêu cầu hủy
            </Button>
          </div>
        </>
      ) : confirmedBeforeArrival && request?.status !== "PENDING" ? (
        <p className="text-sm text-muted">
          Yêu cầu hủy trực tuyến cần được gửi ít nhất 24 giờ trước giờ nhận
          phòng.
        </p>
      ) : null}
      {request?.status === "PENDING" && (
        <p className="text-sm text-muted">
          Đơn vẫn có hiệu lực trong thời gian chờ cơ sở duyệt.
        </p>
      )}
      <Dialog
        title="Gửi yêu cầu hủy đơn?"
        description="Cơ sở sẽ xét duyệt yêu cầu. Tiền hoàn sẽ về tài khoản ngân hàng đã chuyển khoản."
        open={open}
        onOpenChange={(value) => {
          if (!mutation.isLoading) setOpen(value);
        }}
      >
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          {preview ? (
            <p className="text-sm">
              Hoàn dự kiến <strong>{money(preview.amount)}</strong> (
              {preview.percent}%).
            </p>
          ) : (
            <p className="text-sm">Đơn hiện đã hết thời hạn gửi yêu cầu hủy.</p>
          )}
          {booking.scheduledCheckInAt && (
            <p className="text-sm text-muted">
              Nhận phòng dự kiến {instantLabel(booking.scheduledCheckInAt)}.
            </p>
          )}
          <label className="grid gap-2 text-sm">
            Lý do hủy (không bắt buộc)
            <Textarea
              maxLength={255}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={mutation.isLoading}
            />
          </label>
          <ApiError error={mutation.error} />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={mutation.isLoading}
            >
              Quay lại
            </Button>
            <Button
              type="submit"
              disabled={!preview}
              loading={mutation.isLoading}
            >
              Gửi yêu cầu
            </Button>
          </div>
        </form>
      </Dialog>
    </Card>
  );
}

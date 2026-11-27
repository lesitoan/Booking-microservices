"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { useBookingDetail } from "./use-booking-detail";
import { SessionGate } from "@/features/auth/components/session-gate";
import { BookingCancellation } from "@/features/bookings/components/booking-cancellation";
import { BookingCheckInCode } from "@/features/bookings/components/booking-check-in-code";
import { BookingSummary } from "@/features/bookings/components/booking-summary";
import { FinancialSummary } from "@/features/bookings/components/financial-summary";
import { PaymentPanel } from "@/features/payments/components/payment-panel";
import {
  bookingLabels,
  statusTone,
  stayStatus,
} from "@/features/bookings/lib/status";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ApiError } from "@/components/feedback/api-error";
import { Loading, QueryError } from "@/components/feedback/query-state";

const paymentPreparationWindowMs = 45_000;

export function BookingDetailScreen({ id }: { id: string }) {
  return (
    <SessionGate role="CUSTOMER">
      <BookingDetail key={id} id={id} />
    </SessionGate>
  );
}
function BookingDetail({ id }: { id: string }) {
  const model = useBookingDetail(id);
  const value = model.booking.data;
  const [showSuccessOnConfirmation, setShowSuccessOnConfirmation] =
    useState(false);
  const paymentInProgress =
    value?.state === "PAYMENT_PROCESSING" || value?.state === "CONFIRMING";
  if (paymentInProgress && !showSuccessOnConfirmation) {
    setShowSuccessOnConfirmation(true);
  }
  const paymentSuccessOpen =
    showSuccessOnConfirmation && value?.state === "CONFIRMED";
  const preservePaymentLayout = paymentInProgress || paymentSuccessOpen;
  const keepPaymentHeight = useCallback(
    (element: HTMLElement | null) => {
      if (!element || !preservePaymentLayout) return;
      // Removing the QR can shorten the page before the confirmation arrives.
      let minimumHeight = 0;
      const retainHeight = () => {
        const height = element.offsetHeight;
        if (height > minimumHeight) {
          minimumHeight = height;
          element.style.minHeight = minimumHeight + "px";
        }
      };
      retainHeight();
      const observer = new ResizeObserver(retainHeight);
      observer.observe(element);
      return () => {
        observer.disconnect();
        element.style.removeProperty("min-height");
      };
    },
    [preservePaymentLayout],
  );

  if (model.booking.isLoading)
    return <Loading label="Đang tải yêu cầu đặt phòng..." />;
  if (!value)
    return (
      <main className="mx-auto max-w-7xl p-6">
        <QueryError error={model.booking.error} retry={model.booking.refetch} />
      </main>
    );
  const preparingUntil =
    value.state === "PAYMENT_PROCESSING"
      ? new Date(
          Math.min(
            Date.parse(value.updatedAt) + paymentPreparationWindowMs,
            value.holdExpiresAt ? Date.parse(value.holdExpiresAt) : Infinity,
          ),
        ).toISOString()
      : undefined;
  const startingPayment =
    model.action.isLoading && model.action.originalArgs?.action === "pay";
  const currentStay = stayStatus(value);
  const status =
    currentStay?.label ?? bookingLabels[value.state] ?? "Đang cập nhật";
  const checkInCode = value.stay?.checkInCode;
  return (
    <main
      ref={keepPaymentHeight}
      style={preservePaymentLayout ? { overflowAnchor: "none" } : undefined}
      className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6"
    >
      <Link
        className="inline-flex min-h-11 items-center text-sm text-muted"
        href="/bookings"
      >
        ← Đặt phòng của tôi
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{status}</h1>
          <p className="mt-2 break-all text-xs text-muted">
            Mã đặt phòng: {value.bookingId}
          </p>
        </div>
        <Badge tone={statusTone(value.state)}>{status}</Badge>
      </header>
      {model.booking.error && (
        <Card>
          <ApiError error={model.booking.error} />
          <p className="mt-3 text-sm text-muted">
            Đang hiển thị kết quả gần nhất; chưa xác minh được trạng thái mới.
          </p>
          <Button className="mt-3" onClick={() => void model.booking.refetch()}>
            Tải lại
          </Button>
        </Card>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <Card className="space-y-4">
            <h2 className="text-lg font-semibold">Tiến trình đặt phòng</h2>
            {value.state === "PENDING_HOLD" ? (
              <Loading label="Đang giữ phòng. Vui lòng chờ..." />
            ) : (
              <p className="text-sm text-muted">
                {currentStay?.message ??
                  (value.state === "AWAITING_PAYMENT"
                    ? "Phòng đã được giữ tạm. Bắt đầu thanh toán trước khi hết thời gian giữ."
                    : value.state === "FAILED" || value.state === "CANCELLED"
                      ? "Yêu cầu đã kết thúc. Bạn có thể tìm phòng và tạo yêu cầu mới."
                      : "Hệ thống đang xử lý. Kết quả sẽ cập nhật từ máy chủ.")}
              </p>
            )}
            {model.countdown && value.state === "AWAITING_PAYMENT" && (
              <p role="status" className="text-sm font-medium text-primary">
                Thời gian giữ phòng: {model.countdown.label}
              </p>
            )}
            {value.reasonCode && (
              <p className="text-xs text-muted">Mã lý do: {value.reasonCode}</p>
            )}
            <ApiError error={model.action.error} />
            <div className="flex flex-wrap gap-3">
              {value.allowedActions.includes("PAY") && (
                <Button
                  variant="primary"
                  loading={model.action.isLoading}
                  disabled={
                    model.countdown?.remaining === 0 || !!model.booking.error
                  }
                  onClick={() => void model.perform("pay")}
                >
                  {startingPayment
                    ? "Đang bắt đầu thanh toán..."
                    : "Bắt đầu thanh toán"}
                </Button>
              )}
              {value.allowedActions.includes("CANCEL") && (
                <Button
                  variant="danger"
                  disabled={model.action.isLoading || !!model.booking.error}
                  onClick={() => model.setConfirmCancel(true)}
                >
                  Hủy yêu cầu
                </Button>
              )}
              {value.allowedActions.includes("CREATE_NEW_BOOKING") && (
                <Link
                  href="/"
                  className={buttonVariants({ variant: "primary" })}
                >
                  Tìm phòng khác
                </Link>
              )}
            </div>
          </Card>
          {checkInCode && <BookingCheckInCode code={checkInCode} />}
          {value.stay && <BookingCancellation booking={value} />}
          {value.attemptId && value.allowedActions.includes("VIEW_PAYMENT") && (
            <PaymentPanel
              key={value.attemptId}
              id={value.attemptId}
              preparingUntil={preparingUntil}
            />
          )}
          <FinancialSummary
            attemptId={value.attemptId}
            value={value.financialSummary}
          />
        </div>
        <BookingSummary booking={value} />
      </div>
      <Dialog
        open={paymentSuccessOpen}
        onOpenChange={setShowSuccessOnConfirmation}
        title="Thanh toán thành công"
        description="Đặt phòng của bạn đã được xác nhận."
        appearance="success"
      >
        <Button
          className="w-full border-success text-success hover:bg-success-bg"
          onClick={() => setShowSuccessOnConfirmation(false)}
        >
          Đã hiểu
        </Button>
      </Dialog>
      <Dialog
        open={model.confirmCancel}
        onOpenChange={model.setConfirmCancel}
        title="Hủy yêu cầu đặt phòng?"
        description="Phòng đang được giữ sẽ được giải phóng khi máy chủ hoàn tất hủy. Nếu đã chuyển tiền, hệ thống cần đối soát trước khi xử lý hoàn."
      >
        <ApiError error={model.action.error} />
        <div className="mt-5 flex justify-end gap-3">
          <Button
            disabled={model.action.isLoading}
            onClick={() => model.setConfirmCancel(false)}
          >
            Quay lại
          </Button>
          <Button
            variant="danger"
            loading={model.action.isLoading}
            onClick={() => void model.perform("cancel")}
          >
            Xác nhận hủy
          </Button>
        </div>
      </Dialog>
    </main>
  );
}

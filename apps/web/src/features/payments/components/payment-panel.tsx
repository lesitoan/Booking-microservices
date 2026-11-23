"use client";
import { PaymentQr } from "./payment-qr";
import { PaymentEnvironmentNotice } from "./payment-environment-notice";
import { useMemo, useReducer } from "react";
import { useAppSelector } from "@/store/hooks";
import {
  paymentsApi,
  usePaymentQuery,
  useCheckPaymentMutation,
} from "../api/payments-api";
import { useCountdown } from "@/hooks/use-countdown";
import { useIdempotentAction } from "@/hooks/use-idempotent-action";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/components/feedback/api-error";
import { Loading, QueryError } from "@/components/feedback/query-state";
import { money } from "@/lib/format";
export function PaymentPanel({
  id,
  preparingUntil,
}: {
  id: string;
  preparingUntil?: string;
}) {
  const select = useMemo(() => paymentsApi.endpoints.payment.select(id), [id]);
  const cached = useAppSelector(select);
  const preparation = useCountdown(preparingUntil);
  // Booking can expose the attempt ID before Payment consumes the preparation message.
  const waitingForAttempt =
    !!preparingUntil &&
    preparation?.remaining !== 0 &&
    !cached.data &&
    cached.error &&
    "status" in cached.error &&
    cached.error.status === 404;
  const payment = usePaymentQuery(id, {
    pollingInterval:
      cached.error && !waitingForAttempt
        ? 10000
        : cached.data?.instructionsClosed
          ? 0
          : 2000,
    skipPollingIfUnfocused: true,
    refetchOnMountOrArgChange: true,
  });
  const [check, state] = useCheckPaymentMutation();
  const once = useIdempotentAction("check-payment:" + id);
  const [cooldown, setCooldown] = useReducer(
    (_: string, next: string) => next,
    "",
  );
  const cooldownTimer = useCountdown(cooldown);
  const timer = useCountdown(payment.data?.deadline);
  const run = async () => {
    try {
      await once({ id }, (key) => check({ id, key }).unwrap());
      setCooldown(new Date(Date.now() + 30000).toISOString());
    } catch {
      setCooldown(new Date(Date.now() + 30000).toISOString());
    }
  };
  if (
    payment.isLoading ||
    waitingForAttempt ||
    (!payment.error &&
      !payment.data?.instructionsClosed &&
      payment.data?.instruction &&
      !timer)
  )
    return (
      <Card>
        <Loading label="Đang chuẩn bị thông tin thanh toán..." />
      </Card>
    );
  if (!payment.data || payment.error)
    return <QueryError error={payment.error} retry={payment.refetch} />;
  const value = payment.data;
  const instruction = value.instruction;
  const open =
    !value.instructionsClosed &&
    !!instruction &&
    !!timer &&
    timer.remaining > 0;
  return (
    <Card className="space-y-5">
      <h2 className="text-lg font-semibold">Thanh toán chuyển khoản</h2>
      <PaymentEnvironmentNotice environment={value.environment} />
      {open && instruction ? (
        <>
          <p className="text-sm text-muted">
            Chuyển đúng số tiền và nội dung bên dưới. Chỉ xác nhận đặt phòng khi
            máy chủ hoàn tất xử lý.
          </p>
          <PaymentQr key={instruction.qrUrl} url={instruction.qrUrl} />
          <dl className="space-y-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted">Ngân hàng</dt>
              <dd>{instruction.bankName}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted">Số tài khoản</dt>
              <dd className="select-all font-medium">
                {instruction.accountNumber}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted">Số tiền</dt>
              <dd className="whitespace-nowrap font-semibold">
                {money(instruction.amount)}
              </dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted">Nội dung</dt>
              <dd className="select-all font-semibold">
                {instruction.paymentCode}
              </dd>
            </div>
          </dl>
          <p className="text-xs text-muted">
            Thời gian còn lại: {timer?.label || "..."}
          </p>
        </>
      ) : (
        <p role="status" className="text-sm text-muted">
          Hướng dẫn chuyển khoản đã đóng hoặc hết hạn. Không chuyển thêm tiền.
          Máy chủ tiếp tục đối soát các khoản đã nhận.
        </p>
      )}
      <ApiError error={state.error} />
      <Button
        loading={state.isLoading}
        disabled={
          !!cooldown && (cooldownTimer === null || cooldownTimer.remaining > 0)
        }
        onClick={() => void run()}
      >
        Kiểm tra thanh toán
        {cooldownTimer && cooldownTimer.remaining > 0
          ? " (" + cooldownTimer.label + ")"
          : ""}
      </Button>
      <p className="text-xs text-muted">
        Sau khi mô phỏng chuyển khoản, bấm kiểm tra để cập nhật kết quả. Đặt
        phòng được xác nhận khi hệ thống đã đối soát thành công.
      </p>
    </Card>
  );
}

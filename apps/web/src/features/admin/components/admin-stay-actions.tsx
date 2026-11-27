"use client";

import { useState, type FormEvent } from "react";
import { ApiError } from "@/components/feedback/api-error";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { BookingDetail } from "@/features/bookings/api/bookings-api";
import { CancellationStatus } from "@/features/bookings/components/cancellation-status";
import { useIdempotentAction } from "@/hooks/use-idempotent-action";
import { money } from "@/lib/format";
import {
  useManageAdminStayMutation,
  type StayAction,
} from "../api/admin-stays-api";

const labels = {
  CHECK_IN: "Xác nhận nhận phòng",
  CHECK_OUT: "Xác nhận trả phòng",
  APPROVE: "Duyệt hủy",
  REJECT: "Từ chối hủy",
  CANCEL: "Hủy đơn",
} as const;
type Operation = keyof typeof labels;

export function AdminStayActions({ booking }: { booking: BookingDetail }) {
  const [manage, mutation] = useManageAdminStayMutation();
  const once = useIdempotentAction("admin-stay:" + booking.bookingId);
  const [operation, setOperation] = useState<Operation>();
  const [checkInCode, setCheckInCode] = useState("");
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState<"0" | "100" | "">("");
  const stay = booking.stay;
  if (!stay) return null;
  const cancellation = stay.cancellation;
  const actions = stay.adminActions;
  const requiresReason = operation === "REJECT" || operation === "CANCEL";
  const valid =
    operation &&
    (!requiresReason || reason.trim()) &&
    (operation !== "CANCEL" || refund !== "") &&
    (operation !== "CHECK_IN" || /^[2-9A-HJ-NP-Z]{7}$/.test(checkInCode));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || !operation || mutation.isLoading) return;
    let action: StayAction;
    if (operation === "APPROVE" || operation === "REJECT") {
      if (!cancellation) return;
      action = {
        operation,
        cancellationId: cancellation.cancellationId,
        reason: reason.trim() || undefined,
      };
    } else if (operation === "CANCEL") {
      action = {
        operation,
        refundPercent: refund === "100" ? 100 : 0,
        reason: reason.trim(),
      };
    } else if (operation === "CHECK_IN") {
      action = { operation, code: checkInCode };
    } else {
      action = { operation };
    }
    try {
      await once(action, (key) =>
        manage({ id: booking.bookingId, key, action }).unwrap(),
      );
      setCheckInCode("");
      setOperation(undefined);
    } catch {
      // Keep the dialog open so the error and retry remain visible.
    }
  }

  function open(action: Operation) {
    mutation.reset();
    setCheckInCode("");
    setReason("");
    setRefund("");
    setOperation(action);
  }

  return (
    <Card className="space-y-4 lg:col-span-2">
      <h2 className="text-lg font-semibold">Vận hành lưu trú</h2>
      {cancellation && <CancellationStatus value={cancellation} admin />}
      {actions.includes("DECIDE_CANCELLATION") && (
        <p className="text-sm text-muted">
          Xử lý yêu cầu hủy trước khi giao phòng cho khách.
        </p>
      )}
      {!actions.length && !cancellation && (
        <p className="text-sm text-muted">
          Đơn hiện chưa có thao tác lưu trú khả dụng.
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {actions.includes("CHECK_IN") && (
          <Button onClick={() => open("CHECK_IN")}>{labels.CHECK_IN}</Button>
        )}
        {actions.includes("CHECK_OUT") && (
          <Button onClick={() => open("CHECK_OUT")}>{labels.CHECK_OUT}</Button>
        )}
        {actions.includes("DECIDE_CANCELLATION") && (
          <>
            <Button variant="outline" onClick={() => open("REJECT")}>
              {labels.REJECT}
            </Button>
            <Button onClick={() => open("APPROVE")}>{labels.APPROVE}</Button>
          </>
        )}
        {actions.includes("CANCEL") && (
          <Button variant="danger" onClick={() => open("CANCEL")}>
            {labels.CANCEL}
          </Button>
        )}
      </div>
      <Dialog
        open={!!operation}
        onOpenChange={(value) => {
          if (!value && !mutation.isLoading) setOperation(undefined);
        }}
        title={operation ? labels[operation] : "Xác nhận thao tác"}
        description={
          operation === "CHECK_IN"
            ? "Nhập mã 7 ký tự khách cung cấp để xác nhận nhận phòng."
            : operation === "CHECK_OUT"
              ? "Xác nhận sau khi khách đã bàn giao phòng."
              : operation === "REJECT"
                ? "Đơn tiếp tục có hiệu lực và khách sẽ thấy lý do từ chối."
                : "Toàn bộ kỳ lưu trú của đơn sẽ bị hủy và phòng được mở lại trên lịch."
        }
      >
        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          {operation === "CHECK_IN" && (
            <label className="grid gap-2 text-sm">
              Mã nhận phòng
              <Input
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                required
                maxLength={7}
                value={checkInCode}
                onChange={(event) => {
                  setCheckInCode(event.target.value.toUpperCase().trim());
                  if (mutation.isError) mutation.reset();
                }}
                disabled={mutation.isLoading}
                className="font-mono tracking-widest"
              />
            </label>
          )}
          {operation === "APPROVE" && cancellation && (
            <p className="text-sm">
              Số tiền đã chốt{" "}
              <strong>{money(cancellation.refundAmount)}</strong> (
              {cancellation.refundPercent}%).
            </p>
          )}
          {operation === "CANCEL" && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Phương án hoàn tiền</p>
              <Select
                label="Phương án hoàn tiền"
                value={refund}
                placeholder="Chọn hoàn tiền hoặc không hoàn"
                options={[
                  {
                    value: "100",
                    label: "Hoàn 100% · " + money(booking.snapshot.totalAmount),
                  },
                  { value: "0", label: "Không hoàn tiền" },
                ]}
                onValueChange={(value) =>
                  setRefund(value === "100" ? "100" : "0")
                }
              />
              {refund === "100" && (
                <p className="text-sm text-muted">
                  Tiền sẽ về tài khoản đã chuyển khoản.
                </p>
              )}
            </div>
          )}
          {requiresReason && (
            <label className="grid gap-2 text-sm">
              Lý do
              <Textarea
                required
                maxLength={255}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={mutation.isLoading}
              />
            </label>
          )}
          <ApiError error={mutation.error} />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOperation(undefined)}
              disabled={mutation.isLoading}
            >
              Quay lại
            </Button>
            <Button
              type="submit"
              variant={operation === "CANCEL" ? "danger" : "primary"}
              disabled={!valid}
              loading={mutation.isLoading}
            >
              Xác nhận
            </Button>
          </div>
        </form>
      </Dialog>
    </Card>
  );
}

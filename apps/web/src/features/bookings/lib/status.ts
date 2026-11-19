export const bookingLabels: Record<string, string> = {
  PENDING_HOLD: "Đang giữ phòng",
  AWAITING_PAYMENT: "Chờ thanh toán",
  PAYMENT_PROCESSING: "Đang xử lý thanh toán",
  CONFIRMING: "Đang xác nhận phòng",
  CONFIRMED: "Đã xác nhận",
  CANCELLING: "Đang hủy",
  CANCELLED: "Đã hủy",
  FAILED: "Không thể đặt phòng",
  REFUND_PENDING: "Đang hoàn tiền",
  MANUAL_REVIEW: "Cần hỗ trợ",
};
export const activeWorkflow = (state: string) =>
  [
    "PENDING_HOLD",
    "AWAITING_PAYMENT",
    "PAYMENT_PROCESSING",
    "CONFIRMING",
    "CANCELLING",
    "REFUND_PENDING",
  ].includes(state);
export function statusTone(
  state: string,
): "success" | "warning" | "danger" | "neutral" {
  return state === "CONFIRMED"
    ? "success"
    : ["REFUND_PENDING", "MANUAL_REVIEW"].includes(state)
      ? "warning"
      : state === "FAILED"
        ? "danger"
        : "neutral";
}

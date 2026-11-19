import type { Booking } from "../api/bookings-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { money } from "@/lib/format";
const refundLabels: Record<string, string> = {
  REQUESTED: "Đã yêu cầu hoàn",
  PENDING: "Đang hoàn tiền",
  PROCESSING: "Đang xử lý",
  COMPLETED: "Đã hoàn tiền",
  SUCCEEDED: "Đã hoàn tiền",
  FAILED: "Hoàn tiền cần hỗ trợ",
  MANUAL_REVIEW: "Cần hỗ trợ",
};
export function FinancialSummary({
  value,
}: {
  value: Booking["financialSummary"];
}) {
  const issues = value.issues || value.reviews || [];
  const refunds = value.refunds || [];
  if (!issues.length && !refunds.length) return null;
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">Đối soát và hoàn tiền</h2>
      {!!issues.length && (
        <p className="text-sm text-warning">
          Có {issues.length} khoản cần cơ sở hỗ trợ đối soát. Giữ lại chứng từ
          chuyển khoản để được xử lý.
        </p>
      )}
      {refunds.map((refund) => (
        <div
          key={refund.receiptId}
          className="flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <span className="whitespace-nowrap font-medium">
            {money(refund.amount)}
          </span>
          <Badge tone="warning">
            {refundLabels[refund.state] || refund.state}
          </Badge>
        </div>
      ))}
    </Card>
  );
}

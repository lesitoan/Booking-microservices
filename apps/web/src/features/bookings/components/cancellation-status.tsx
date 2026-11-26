import Link from "next/link";
import type { components } from "@/types/api.generated";
import { instantLabel, money } from "@/lib/format";

type Cancellation = NonNullable<
  components["schemas"]["booking_StayOperations"]["cancellation"]
>;

const refundLabels = {
  PENDING: "Đang hoàn tiền",
  SUCCEEDED: "Đã hoàn tiền",
  REQUIRES_ATTENTION: "Hoàn tiền cần kiểm tra",
} as const;

export function CancellationStatus({
  value,
  admin,
}: {
  value: Cancellation;
  admin?: boolean;
}) {
  const status =
    value.status === "PENDING"
      ? "Chờ duyệt hủy"
      : value.status === "REJECTED"
        ? "Yêu cầu hủy đã bị từ chối"
        : "Đã duyệt hủy";
  return (
    <div className="space-y-2 border border-border p-3 text-sm">
      <p className="font-semibold">{status}</p>
      <p className="text-muted">
        Yêu cầu lúc {instantLabel(value.requestedAt)}
      </p>
      {value.reason && <p>Lý do hủy – {value.reason}</p>}
      {value.decisionReason && value.decisionReason !== value.reason && (
        <p>Phản hồi – {value.decisionReason}</p>
      )}
      {value.status !== "REJECTED" && (
        <p>
          {value.refundPercent === 0 ? (
            "Không hoàn tiền"
          ) : (
            <>
              Số tiền hoàn {money(value.refundAmount)} ({value.refundPercent}%)
            </>
          )}
        </p>
      )}
      {value.refundState && (
        <p role="status" className="font-medium">
          {refundLabels[value.refundState]}
        </p>
      )}
      {admin && value.refundId && (
        <Link
          className="text-primary underline"
          href={"/admin/payments/refunds/" + value.refundId}
        >
          Xem lệnh hoàn tiền
        </Link>
      )}
    </div>
  );
}

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Loading, QueryError } from "@/components/feedback/query-state";

export function AdminHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {title}
        </h1>
        {description && (
          <p className="mt-2 text-sm text-muted">{description}</p>
        )}
      </div>
      {action && <div className="ml-auto">{action}</div>}
    </header>
  );
}

export function AdminData<T>({
  data,
  error,
  retry,
  children,
}: {
  data: T | undefined;
  error?: unknown;
  retry: () => unknown;
  children: (data: T) => ReactNode;
}) {
  if (error && data === undefined)
    return <QueryError error={error} retry={retry} />;
  if (data === undefined) return <Loading />;
  return (
    <>
      {error ? (
        <div className="mb-3">
          <QueryError error={error} retry={retry} />
        </div>
      ) : null}
      {children(data)}
    </>
  );
}

export function AdminTable({
  columns,
  children,
}: {
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:py-3">
        <thead className="bg-[#edf2fa] text-xs font-semibold whitespace-nowrap text-[#3b506f]">
          <tr>
            {columns.map((column) => (
              <th
                scope="col"
                key={column}
                className={column === "Thao tác" ? "text-right" : undefined}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-strong">{children}</tbody>
      </table>
    </div>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

export function Feedback({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="rounded-xl bg-success-bg p-3 text-sm text-success"
    >
      {children}
    </p>
  );
}

const labels: Record<
  string,
  [string, "neutral" | "success" | "info" | "warning" | "danger"]
> = {
  WAIT_HOLD: ["Chờ giữ phòng", "info"],
  WAIT_CUSTOMER_PAYMENT: ["Chờ khách thanh toán", "info"],
  WAIT_PAYMENT: ["Chờ kết quả thanh toán", "info"],
  WAIT_CONFIRM: ["Chờ xác nhận phòng", "info"],
  COMPENSATING: ["Đang xử lý bù", "warning"],
  WAIT_REFUND: ["Chờ hoàn tiền", "warning"],
  COMPLETED: ["Hoàn tất", "success"],
  COMPENSATED: ["Đã xử lý bù", "neutral"],
  NEEDS_ATTENTION: ["Cần phục hồi", "warning"],
  HELD: ["Giữ tạm", "warning"],
  BOOKED: ["Đã đặt", "info"],
  CONFIRMED: ["Đã xác nhận", "info"],
  AVAILABLE: ["Còn trống", "neutral"],
  RELEASED: ["Đã giải phóng", "neutral"],
  EXPIRED: ["Đã hết hạn", "neutral"],
  CLOSED: ["Đã đóng", "neutral"],
  WAIT_CLOSE: ["Chờ đóng lượt giữ và thanh toán", "warning"],
  REFUND_PENDING: ["Đang hoàn tiền", "warning"],
  MANUAL_REVIEW: ["Cần kiểm tra thủ công", "warning"],
  TERMINAL_REVIEW: ["Hoàn tiền thất bại, cần kiểm tra", "danger"],
  INTENT_STORED: ["Đã tiếp nhận", "info"],
  SUBMITTING: ["Đang gửi yêu cầu", "info"],
  PENDING: ["Chờ kết quả", "warning"],
  UNKNOWN: ["Chưa rõ kết quả", "warning"],
  SUCCEEDED: ["Thành công", "success"],
  FAILED: ["Thất bại", "danger"],
  REJECTED: ["Bị từ chối", "danger"],
  OPEN: ["Cần kiểm tra", "warning"],
  RESOLVED: ["Đã xử lý", "success"],
  MAPPED: ["Đã đối chiếu", "success"],
  WEBHOOK_ONLY: ["Có webhook", "info"],
  ID_MAPPING_REVIEW: ["Cần xác minh giao dịch", "warning"],
  ALLOCATED: ["Đã ghi nhận thanh toán", "success"],
};

export const statusLabel = (state: string) =>
  labels[state]?.[0] ?? "Trạng thái chưa được phân loại";

export function AdminStatus({ state }: { state: string }) {
  return (
    <Badge
      tone={labels[state]?.[1]}
      title={labels[state] ? undefined : state}
      className="whitespace-nowrap"
    >
      {statusLabel(state)}
    </Badge>
  );
}

const reasons: Record<string, string> = {
  AMOUNT_MISMATCH: "Sai số tiền",
  EXTRA_PAYMENT: "Chuyển tiền thêm",
  LATE_PAYMENT: "Chuyển tiền muộn",
  UNMATCHED: "Chưa khớp mã thanh toán",
  ID_MAPPING_REVIEW: "Cần xác minh giao dịch",
  WRONG_ACCOUNT: "Sai tài khoản",
  WRONG_BANK: "Sai ngân hàng",
  CONFIRM_REJECTED: "Xác nhận phòng bị từ chối",
  HOLD_EXPIRED: "Quá hạn giữ phòng",
  HOLD_RESULT_TIMEOUT: "Quá thời gian chờ kết quả giữ phòng",
  REFUND_FINAL_FAILURE: "Hoàn tiền thất bại",
  REFUND_UNCERTAIN: "Chưa xác định được kết quả hoàn tiền",
  OUTGOING_IGNORED: "Giao dịch tiền ra không dùng để xác nhận đặt phòng",
  CUSTOMER_CANCELLED: "Khách đã hủy yêu cầu",
  QUOTE_SNAPSHOT_MISMATCH: "Thông tin giữ phòng không khớp báo giá",
  INTENT_CLOSED: "Yêu cầu giữ phòng đã đóng",
  QUOTE_EXPIRED: "Báo giá đã hết hạn",
  QUOTE_ALREADY_USED: "Báo giá đã được sử dụng",
  ROOM_INACTIVE: "Phòng đã ngừng nhận đặt",
  ROOM_UNAVAILABLE: "Phòng không còn trống",
  PROPERTY_NOT_ACCEPTING_BOOKINGS: "Cơ sở đang tạm ngừng nhận đặt phòng",
  CAPACITY_EXCEEDED: "Vượt sức chứa của phòng",
  RESERVATION_NOT_FOUND: "Không tìm thấy lượt giữ phòng",
  NOT_RELEASABLE_CONFIRMED: "Không thể giải phóng phòng đã xác nhận",
  DEADLINE_EXPIRED: "Đã quá hạn xử lý",
  INVALID_PAYMENT_PROOF: "Thông tin thanh toán không khớp",
  PAYMENT_DECLINED: "Thanh toán bị từ chối",
  ATTEMPT_CLOSED: "Lượt thanh toán đã đóng",
  INVALID_SNAPSHOT: "Thông tin thanh toán không hợp lệ",
  RECEIPT_MAPPING_REQUIRED: "Cần đối soát giao dịch gốc",
  PROVIDER_TIMEOUT: "SePay phản hồi quá thời gian chờ",
  PROVIDER_UNKNOWN: "Chưa xác định được lỗi từ SePay",
  REFUND_SCHEMA_MISMATCH: "Phản hồi hoàn tiền từ SePay không hợp lệ",
  UNSUPPORTED_BANK: "Ngân hàng chưa hỗ trợ hoàn tiền",
  UNSUPPORTED_CURRENCY: "Đơn vị tiền tệ chưa được hỗ trợ",
  NOT_AVAILABLE: "Tài khoản chưa được bật tính năng hoàn tiền",
  NOT_REFUNDABLE: "Giao dịch không đủ điều kiện hoàn tiền",
  ALREADY_REFUNDED: "Giao dịch đã được hoàn tiền",
  NO_ORIGINAL_TRANSACTION: "Không tìm thấy giao dịch gốc",
  UNSUPPORTED_AMOUNT_PRECISION: "Số tiền hoàn không hợp lệ",
};
export const reasonLabel = (reason: string | null) => {
  if (!reason) return "—";
  if (/^PROVIDER_HTTP_\d{3}$/.test(reason))
    return "SePay trả lỗi HTTP " + reason.slice(-3);
  return reasons[reason] ?? labels[reason]?.[0] ?? "Lý do chưa được phân loại";
};
export const shortId = (id: string) => id.slice(0, 8).toUpperCase();

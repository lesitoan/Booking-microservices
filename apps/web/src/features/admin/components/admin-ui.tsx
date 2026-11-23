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
      {action}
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
              <th scope="col" key={column}>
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
  INTENT_STORED: ["Đã tiếp nhận", "info"],
  SUBMITTING: ["Đang gửi yêu cầu", "info"],
  PENDING: ["Chờ kết quả", "warning"],
  UNKNOWN: ["Chưa rõ kết quả", "warning"],
  SUCCEEDED: ["Thành công", "success"],
  FAILED: ["Thất bại", "danger"],
  REJECTED: ["Bị từ chối", "danger"],
  OPEN: ["Cần kiểm tra", "warning"],
  MAPPED: ["Đã đối chiếu", "success"],
  WEBHOOK_ONLY: ["Có webhook", "info"],
  ID_MAPPING_REVIEW: ["Cần xác minh giao dịch", "warning"],
  ALLOCATED: ["Đã ghi nhận thanh toán", "success"],
};

export const statusLabel = (state: string) => labels[state]?.[0] ?? state;

export function AdminStatus({ state }: { state: string }) {
  return (
    <Badge tone={labels[state]?.[1]} className="whitespace-nowrap">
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
};
export const reasonLabel = (reason: string | null) =>
  reason ? (reasons[reason] ?? reason) : "—";
export const shortId = (id: string) => id.slice(0, 8).toUpperCase();

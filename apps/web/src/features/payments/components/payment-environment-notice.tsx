import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
export function PaymentEnvironmentNotice({
  environment,
}: {
  environment?: "disabled" | "sandbox" | "test";
}) {
  if (!environment || environment === "disabled") return null;
  return (
    <div className="space-y-2 rounded-xl bg-primary-light p-4">
      <Badge tone="info">
        <FlaskConical size={14} aria-hidden />
        {environment === "sandbox"
          ? "Thanh toán thử nghiệm · SePay Sandbox"
          : "Thanh toán giả lập nội bộ"}
      </Badge>
      <p className="text-sm text-muted">
        {environment === "sandbox"
          ? "Không chuyển tiền thật. Tạo giao dịch trong SePay Test mode với đúng tài khoản, số tiền và nội dung bên dưới; kết quả sẽ tự cập nhật trên trang này."
          : "Chế độ này chưa kết nối SePay và không tạo QR ngân hàng. Giao dịch được mô phỏng bằng công cụ kiểm thử của dự án."}
      </p>
      {environment === "sandbox" && (
        <Link
          href="https://my.sepay.vn"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary"
        >
          Mở SePay để mô phỏng chuyển khoản ↗
        </Link>
      )}
    </div>
  );
}

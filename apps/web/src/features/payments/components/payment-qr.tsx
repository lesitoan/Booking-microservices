"use client";
import { useReducer } from "react";
import Image from "next/image";
import { QrCode } from "lucide-react";
export function PaymentQr({ url }: { url: string | null }) {
  const [failed, markFailed] = useReducer(() => true, false);
  if (!url || !/^https:\/\//.test(url))
    return (
      <p className="text-sm text-muted">
        Yêu cầu này chưa có ảnh QR. Dùng thông tin chuyển khoản bên dưới để mô
        phỏng giao dịch.
      </p>
    );
  if (failed)
    return (
      <div
        role="status"
        className="space-y-2 rounded-xl bg-background p-4 text-sm text-muted"
      >
        <QrCode size={24} aria-hidden />
        <p>
          Không tải được ảnh QR. Bạn vẫn có thể mô phỏng giao dịch bằng đúng số
          tiền và nội dung bên dưới.
        </p>
      </div>
    );
  return (
    <figure className="space-y-2">
      <Image
        src={url}
        alt="Mã QR chuyển khoản thử nghiệm của yêu cầu này"
        width={240}
        height={240}
        className="mx-auto rounded-xl"
        unoptimized
        onError={markFailed}
      />
      <figcaption className="text-center text-xs text-muted">
        QR thử nghiệm · Không chuyển tiền bằng ứng dụng ngân hàng thật
      </figcaption>
    </figure>
  );
}

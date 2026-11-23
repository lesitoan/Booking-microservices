"use client";
import { useState } from "react";
import Image from "next/image";
import { QrCode } from "lucide-react";
import { Loading } from "@/components/feedback/query-state";
import { cn } from "@/lib/cn";
export function PaymentQr({ url }: { url: string | null }) {
  const [imageState, setImageState] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  if (!url || !/^https:\/\//.test(url))
    return (
      <p className="text-sm text-muted">
        Yêu cầu này chưa có ảnh QR. Dùng thông tin chuyển khoản bên dưới để mô
        phỏng giao dịch.
      </p>
    );
  if (imageState === "failed")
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
      <div className="relative">
        {imageState === "loading" && (
          <div className="absolute inset-0 grid place-items-center">
            <Loading label="Đang tải mã QR..." />
          </div>
        )}
        <Image
          src={url}
          alt="Mã QR chuyển khoản thử nghiệm của yêu cầu này"
          width={240}
          height={240}
          className={cn(
            "mx-auto rounded-xl",
            imageState === "loading" && "opacity-0",
          )}
          aria-hidden={imageState === "loading"}
          unoptimized
          onLoad={() => setImageState("ready")}
          onError={() => setImageState("failed")}
        />
      </div>
      <figcaption className="text-center text-xs text-muted">
        QR thử nghiệm · Không chuyển tiền bằng ứng dụng ngân hàng thật
      </figcaption>
    </figure>
  );
}

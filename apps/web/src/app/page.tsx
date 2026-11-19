import Link from "next/link";
import { ArrowRight, BedDouble, CheckCircle2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
export default function FoundationPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-6 p-4 sm:p-6">
      <div className="flex items-center gap-3 text-primary">
        <BedDouble size={28} />
        <span className="text-lg font-semibold">An Nhiên</span>
      </div>
      <div>
        <p className="mb-2 text-sm text-muted">Frontend · Giai đoạn nền tảng</p>
        <h1 className="text-2xl font-semibold">
          Một nền tảng chung, trải nghiệm nhất quán.
        </h1>
        <p className="mt-3 leading-7 text-muted">
          Khung Next.js đã sẵn sàng với Redux Toolkit, RTK Query và bộ giao diện
          xanh dương dùng chung. Các màn Customer và Admin sẽ được dựng theo bố
          cục bạn duyệt.
        </p>
      </div>
      <Card>
        <h2 className="mb-4 font-semibold">Đã chuẩn bị</h2>
        <ul className="space-y-3 text-sm">
          {[
            "Kết nối API qua Gateway",
            "Khôi phục phiên bằng cookie HttpOnly",
            "Button, Input, Select, DateRangePicker và Dialog dùng chung",
            "Schema API thuộc riêng web; không import source backend",
          ].map((text) => (
            <li key={text} className="flex gap-2">
              <CheckCircle2 className="size-4 shrink-0 text-success" />
              {text}
            </li>
          ))}
        </ul>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/design-system"
          className={buttonVariants({ variant: "primary" })}
        >
          Xem bộ UI dùng chung
          <ArrowRight />
        </Link>
        <a href="http://localhost:3901" className={buttonVariants()}>
          Chọn bố cục giao diện
        </a>
      </div>
      <p className="text-xs text-muted">
        Đây là trang bàn giao nền tảng, chưa phải trang đặt phòng hoàn chỉnh.
      </p>
    </main>
  );
}

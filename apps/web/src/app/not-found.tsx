import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-6 py-24">
      <p className="text-sm text-muted">404</p>
      <h1 className="text-xl font-semibold">Không tìm thấy trang</h1>
      <p className="text-muted">
        Trang có thể đã được chuyển hoặc đường dẫn chưa chính xác.
      </p>
      <Link href="/" className={buttonVariants({ variant: "primary" })}>
        Về trang chủ
      </Link>
    </main>
  );
}

"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <main className="mx-auto max-w-xl space-y-4 p-6 py-24">
      <h1 className="text-xl font-semibold">Không thể tải nội dung</h1>
      <p className="text-muted">
        Bạn có thể thử lại. Các yêu cầu đã gửi sẽ không được tự động tạo lại.
      </p>
      <Button onClick={reset}>Thử tải lại</Button>
    </main>
  );
}

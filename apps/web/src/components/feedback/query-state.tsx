import type { ReactNode } from "react";
import { LoaderCircle, SearchX } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ApiError } from "./api-error";
export function Loading({ label = "Đang tải dữ liệu..." }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-3 py-16 text-sm text-muted"
    >
      <LoaderCircle size={20} className="animate-spin" aria-hidden />
      {label}
    </div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center gap-3 py-12 text-center">
      <SearchX size={28} className="text-muted" aria-hidden />
      <h2 className="font-semibold">{title}</h2>
      {children && (
        <div className="max-w-md text-sm text-muted">{children}</div>
      )}
    </Card>
  );
}
export function QueryError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => unknown;
}) {
  return (
    <Card className="space-y-4">
      <ApiError error={error} />
      <Button onClick={() => void retry()}>Tải lại</Button>
    </Card>
  );
}

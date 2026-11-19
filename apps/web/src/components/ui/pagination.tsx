"use client";
import { Button } from "./button";
export function Pagination({
  page,
  pageSize,
  total,
  onChange,
  label = "Phân trang",
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
  label?: string;
}) {
  if (total <= pageSize) return null;
  return (
    <nav className="flex items-center justify-center gap-4" aria-label={label}>
      <Button disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Trước
      </Button>
      <span className="text-sm tabular-nums">
        Trang {page} / {Math.ceil(total / pageSize)}
      </span>
      <Button
        disabled={page * pageSize >= total}
        onClick={() => onChange(page + 1)}
      >
        Sau
      </Button>
    </nav>
  );
}

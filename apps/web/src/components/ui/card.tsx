import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-border bg-surface p-4 sm:p-5",
        className,
      )}
      {...props}
    />
  );
}

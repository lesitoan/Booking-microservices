import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
export const inputClass =
  "h-11 w-full rounded-xl border border-border-strong bg-surface px-4 text-base text-foreground placeholder:text-muted transition-colors focus:border-focus focus:ring-2 focus:ring-ring-focus disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-red-500 md:h-10 md:text-sm";
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(inputClass, "min-h-28 py-3", className)}
      {...props}
    />
  );
}

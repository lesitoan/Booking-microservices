"use client";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  size = "default",
  appearance = "default",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
  size?: "default" | "wide";
  appearance?: "default" | "success";
}) {
  const success = appearance === "success";
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/35" />
        <DialogPrimitive.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-32px)] -translate-x-1/2 -translate-y-1/2 overflow-auto",
            success
              ? "max-w-sm px-2 py-8"
              : "rounded-2xl bg-surface p-6 shadow-xl",
            !success && (size === "wide" ? "max-w-5xl" : "max-w-lg"),
          )}
        >
          <div
            className={
              success
                ? "relative bg-surface px-6 pt-11 pb-6 text-center sm:px-8"
                : undefined
            }
          >
            {success && (
              <span className="absolute top-0 left-1/2 grid size-14 -translate-1/2 place-items-center rounded-full! bg-success text-white">
                <Check className="size-8" strokeWidth={3} aria-hidden />
              </span>
            )}
            <div
              className={cn(
                "mb-2 flex items-center gap-3",
                success ? "justify-center" : "justify-between",
              )}
            >
              <DialogPrimitive.Title
                className={cn("font-semibold", success ? "text-xl" : "text-lg")}
              >
                {title}
              </DialogPrimitive.Title>
              {!success && (
                <DialogPrimitive.Close asChild>
                  <Button variant="ghost" size="icon" aria-label="Đóng">
                    <X />
                  </Button>
                </DialogPrimitive.Close>
              )}
            </div>
            <DialogPrimitive.Description className="mb-5 text-sm text-muted">
              {description}
            </DialogPrimitive.Description>
            {children}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

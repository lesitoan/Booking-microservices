"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function BookingCheckInCode({ code }: { code: string }) {
  const [copyResult, setCopyResult] = useState<"copied" | "failed">();

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyResult("copied");
    } catch {
      setCopyResult("failed");
    }
  }

  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-semibold">Mã nhận phòng</h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <code className="select-all whitespace-nowrap bg-primary-light px-3 py-2 text-lg font-semibold tracking-widest text-primary">
          {code}
        </code>
        <Button size="sm" onClick={() => void copyCode()}>
          <Copy aria-hidden />
          Sao chép mã
        </Button>
      </div>
      <p className="text-sm text-muted">
        Đưa mã này cho lễ tân khi nhận phòng.
      </p>
      {copyResult && (
        <p role="status" className="text-sm text-muted">
          {copyResult === "copied"
            ? "Đã sao chép mã."
            : "Chưa sao chép được. Bạn có thể chọn và sao chép mã ở trên."}
        </p>
      )}
    </Card>
  );
}

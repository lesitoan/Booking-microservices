"use client";
import { useEffect, useState } from "react";
export function useCountdown(deadline?: string | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [deadline]);
  if (!deadline || now === null) return null;
  const remaining = Math.max(
    0,
    Math.ceil((new Date(deadline).getTime() - now) / 1000),
  );
  return {
    remaining,
    label:
      Math.floor(remaining / 60)
        .toString()
        .padStart(2, "0") +
      ":" +
      (remaining % 60).toString().padStart(2, "0"),
  };
}

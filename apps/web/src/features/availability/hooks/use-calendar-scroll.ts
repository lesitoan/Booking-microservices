"use client";
import { useEffect, useRef } from "react";
export function useCalendarScroll(
  fromDate: string,
  toDate: string,
  today: string,
) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    const current = container.querySelector<HTMLElement>(
      '[data-calendar-date="' + today + '"]',
    );
    const header = container.querySelector("thead");
    container.scrollTop = current
      ? current.offsetTop - (header?.getBoundingClientRect().height || 0)
      : 0;
  }, [fromDate, toDate, today]);
  return ref;
}

"use client";

import { useEffect } from "react";

export function Scrollbars() {
  useEffect(() => {
    const timers = new Map<HTMLElement, number>();
    function show(event: Event) {
      const target =
        event.target === document ? document.scrollingElement : event.target;
      if (!(target instanceof HTMLElement)) return;

      target.dataset.scrolling = "";
      window.clearTimeout(timers.get(target));
      const timer = window.setTimeout(() => {
        delete target.dataset.scrolling;
        timers.delete(target);
      }, 650);
      timers.set(target, timer);
    }

    document.addEventListener("scroll", show, { capture: true, passive: true });
    return () => {
      document.removeEventListener("scroll", show, true);
      for (const [target, timer] of timers) {
        window.clearTimeout(timer);
        delete target.dataset.scrolling;
      }
    };
  }, []);

  return null;
}

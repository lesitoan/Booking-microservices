"use client";
import { useRouter, useSearchParams } from "next/navigation";
import {
  addDays,
  addMonths,
  addWeeks,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { z } from "zod";
import { todayInProperty } from "@/features/catalog/lib/stay-search";
import { dateLabel } from "@/lib/format";
import { useAvailabilityCalendarQuery } from "../api/availability-api";
export type CalendarView = "week" | "month";
export function useAvailabilityCalendar() {
  const params = useSearchParams();
  const router = useRouter();
  const view: CalendarView =
    params.get("calendarView") === "week" ? "week" : "month";
  const parsed = z.iso.date().safeParse(params.get("calendarDate"));
  const anchor = parsed.success ? parsed.data : todayInProperty();
  const requested = Number(params.get("calendarPage") || 1);
  const page =
    Number.isInteger(requested) && requested > 0 && requested <= 100000
      ? requested
      : 1;
  const start =
    view === "month"
      ? startOfMonth(parseISO(anchor))
      : startOfWeek(parseISO(anchor), { weekStartsOn: 1 });
  const end = view === "month" ? addMonths(start, 1) : addDays(start, 7);
  const fromDate = format(start, "yyyy-MM-dd"),
    toDate = format(end, "yyyy-MM-dd");
  const query = useAvailabilityCalendarQuery(
    { fromDate, toDate, page, pageSize: 12 },
    { pollingInterval: 30000, skipPollingIfUnfocused: true },
  );
  function update(values: {
    view?: CalendarView;
    anchor?: string;
    page?: number;
  }) {
    const next = new URLSearchParams(params.toString());
    next.set("calendarView", values.view || view);
    next.set("calendarDate", values.anchor || anchor);
    next.set("calendarPage", String(values.page || 1));
    router.replace("/?" + next.toString(), { scroll: false });
  }
  function move(direction: number) {
    update({
      anchor: format(
        view === "month"
          ? addMonths(parseISO(anchor), direction)
          : addWeeks(parseISO(anchor), direction),
        "yyyy-MM-dd",
      ),
    });
  }
  return {
    view,
    page,
    query,
    data: query.currentData,
    fromDate,
    toDate,
    title:
      view === "month"
        ? format(start, "'Tháng' MM/yyyy")
        : dateLabel(fromDate) +
          " — " +
          dateLabel(format(addDays(end, -1), "yyyy-MM-dd")),
    setView: (value: CalendarView) => update({ view: value }),
    previous: () => move(-1),
    next: () => move(1),
    today: () => update({ anchor: todayInProperty() }),
    setPage: (value: number) => update({ page: value }),
  };
}

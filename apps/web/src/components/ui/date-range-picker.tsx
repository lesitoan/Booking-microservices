"use client";
import * as Popover from "@radix-ui/react-popover";
import { DayPicker, type DateRange } from "react-day-picker";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { format, parseISO } from "date-fns";
import { dateConfig } from "@/lib/config/date";
import { inputClass } from "./input";
import { cn } from "@/lib/cn";
export type StayRange = { checkIn: string; checkOut: string };
export function DateRangePicker({
  value,
  onChange,
  minDate,
  id,
  label = "Ngày nhận và trả phòng",
}: {
  value: StayRange;
  onChange: (value: StayRange) => void;
  minDate?: string;
  id?: string;
  label?: string;
}) {
  const selected: DateRange = {
    from: value.checkIn ? parseISO(value.checkIn) : undefined,
    to: value.checkOut ? parseISO(value.checkOut) : undefined,
  };
  const summary = selected.from
    ? format(selected.from, dateConfig.format) +
      " – " +
      (selected.to ? format(selected.to, dateConfig.format) : "Ngày trả")
    : "Chọn khoảng ngày";
  return (
    <Popover.Root>
      <Popover.Trigger
        id={id}
        aria-label={label}
        className={cn(
          inputClass,
          "flex items-center justify-between gap-3 whitespace-nowrap",
        )}
      >
        <span>{summary}</span>
        <CalendarDays size={16} aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          className="z-50 max-w-[calc(100vw-32px)] rounded-2xl border border-border-strong bg-surface p-4 shadow-lg"
        >
          <DayPicker
            mode="range"
            selected={selected}
            onSelect={(range) =>
              onChange({
                checkIn: range?.from ? format(range.from, "yyyy-MM-dd") : "",
                checkOut: range?.to ? format(range.to, "yyyy-MM-dd") : "",
              })
            }
            min={1}
            locale={dateConfig.locale}
            weekStartsOn={dateConfig.weekStartsOn}
            disabled={minDate ? { before: parseISO(minDate) } : undefined}
            classNames={{
              month_caption:
                "mb-3 flex h-10 items-center text-sm font-semibold",
              nav: "absolute right-4 top-4 flex gap-1",
              button_previous:
                "flex size-9 items-center justify-center rounded-lg hover:bg-background",
              button_next:
                "flex size-9 items-center justify-center rounded-lg hover:bg-background",
              weekday: "size-10 text-xs font-medium text-muted",
              day: "size-10 p-0 text-center text-sm",
              day_button: "size-10 rounded-lg hover:bg-background",
              selected: "bg-primary-light",
              range_start: "rounded-l-lg bg-primary text-primary-foreground",
              range_end: "rounded-r-lg bg-primary text-primary-foreground",
              disabled: "opacity-30",
              today: "font-bold underline underline-offset-4",
              root: "relative",
            }}
            components={{
              Chevron: ({ orientation }) =>
                orientation === "left" ? (
                  <ChevronLeft size={16} />
                ) : (
                  <ChevronRight size={16} />
                ),
            }}
          />
          <Popover.Arrow className="fill-surface" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

"use client";
import * as Popover from "@radix-ui/react-popover";
import { useState } from "react";
import {
  DayPicker,
  type DayPickerProps,
  type DateRange,
} from "react-day-picker";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { format, parseISO } from "date-fns";
import { dateConfig } from "@/lib/config/date";
import { inputClass } from "./input";
import { cn } from "@/lib/cn";
export type StayRange = { checkIn: string; checkOut: string };

export function DatePicker({
  value,
  onChange,
  label,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  disabled?: boolean;
}) {
  const selected = value ? parseISO(value) : undefined;
  return (
    <CalendarPopover
      label={label}
      summary={selected ? format(selected, dateConfig.format) : "Chọn ngày"}
      disabled={disabled}
      closeOnSelect
      calendar={{
        mode: "single",
        required: true,
        defaultMonth: selected,
        selected,
        onSelect: (day) => onChange(format(day, "yyyy-MM-dd")),
      }}
    />
  );
}

export function DateRangePicker({
  value,
  onChange,
  minDate,
  id,
  disabled,
  label = "Ngày nhận và trả phòng",
}: {
  value: StayRange;
  onChange: (value: StayRange) => void;
  minDate?: string;
  id?: string;
  disabled?: boolean;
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
    <CalendarPopover
      id={id}
      label={label}
      summary={summary}
      disabled={disabled}
      calendar={{
        mode: "range",
        defaultMonth: selected.from,
        selected,
        onSelect: (range) =>
          onChange({
            checkIn: range?.from ? format(range.from, "yyyy-MM-dd") : "",
            checkOut: range?.to ? format(range.to, "yyyy-MM-dd") : "",
          }),
        min: 1,
        disabled: minDate ? { before: parseISO(minDate) } : undefined,
      }}
    />
  );
}

function CalendarPopover({
  id,
  label,
  summary,
  disabled,
  closeOnSelect,
  calendar,
}: {
  id?: string;
  label: string;
  summary: string;
  disabled?: boolean;
  closeOnSelect?: boolean;
  calendar: DayPickerProps;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        id={id}
        aria-label={label + ": " + summary}
        disabled={disabled}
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
            {...calendar}
            onDayClick={
              closeOnSelect
                ? (_, modifiers) => {
                    if (!modifiers.disabled) setOpen(false);
                  }
                : undefined
            }
            locale={dateConfig.locale}
            weekStartsOn={dateConfig.weekStartsOn}
            classNames={{
              month_caption:
                "mb-3 flex h-10 items-center text-sm font-semibold",
              nav: "absolute right-4 top-4 flex gap-1",
              button_previous:
                "flex size-9 items-center justify-center rounded-lg hover:bg-background",
              button_next:
                "flex size-9 items-center justify-center rounded-lg hover:bg-background",
              weekday: "size-8 text-xs font-medium text-muted sm:size-10",
              day: "size-8 p-0 text-center text-sm sm:size-10",
              day_button: "size-8 rounded-lg hover:bg-background sm:size-10",
              selected: closeOnSelect
                ? "rounded-lg bg-primary text-primary-foreground"
                : "bg-primary-light",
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

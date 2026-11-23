"use client";
import { useId } from "react";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import {
  emptyStayDates,
  todayInProperty,
  type StayDates,
} from "../lib/stay-search";

export function StayDatesField({
  value,
  onChange,
  error,
  clearable,
  disabled,
}: {
  value: StayDates;
  onChange: (value: StayDates) => void;
  error?: string;
  clearable?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2 text-sm">
        <label className="font-medium" htmlFor={id}>
          Nhận phòng — Trả phòng
        </label>
        {clearable && (value.checkIn || value.checkOut) && (
          <button
            type="button"
            className="shrink-0 text-primary underline underline-offset-2"
            onClick={() => onChange(emptyStayDates)}
            disabled={disabled}
          >
            Bỏ ngày
          </button>
        )}
      </div>
      <DateRangePicker
        id={id}
        minDate={todayInProperty()}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
      {error && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

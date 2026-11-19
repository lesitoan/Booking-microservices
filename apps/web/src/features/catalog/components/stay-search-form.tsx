"use client";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  staySchema,
  todayInProperty,
  type StaySearch,
} from "../lib/stay-search";
export function StaySearchForm({
  value,
  onSubmit,
  busy = false,
  capacity = 20,
  label = "Tìm phòng trống",
}: {
  value?: StaySearch;
  onSubmit: (value: StaySearch) => unknown;
  busy?: boolean;
  capacity?: number;
  label?: string;
}) {
  const form = useForm<StaySearch>({
    resolver: zodResolver(staySchema),
    defaultValues: value || { checkIn: "", checkOut: "", guestCount: 2 },
  });
  const checkOut = useWatch({ control: form.control, name: "checkOut" });
  return (
    <form
      className="grid gap-4 md:grid-cols-[2fr_1fr_auto] md:items-start"
      noValidate
      onSubmit={form.handleSubmit((v) => onSubmit(v))}
    >
      <div>
        <label
          className="mb-2 block w-fit text-sm font-medium"
          htmlFor="stay-dates"
        >
          Nhận phòng — Trả phòng
        </label>
        <Controller
          name="checkIn"
          control={form.control}
          render={({ field }) => (
            <DateRangePicker
              id="stay-dates"
              minDate={todayInProperty()}
              value={{ checkIn: field.value, checkOut }}
              onChange={(range) => {
                field.onChange(range.checkIn);
                form.setValue("checkOut", range.checkOut, {
                  shouldValidate: true,
                });
              }}
            />
          )}
        />
        {(form.formState.errors.checkIn || form.formState.errors.checkOut) && (
          <p role="alert" className="mt-2 text-xs text-danger">
            {form.formState.errors.checkIn?.message ||
              form.formState.errors.checkOut?.message}
          </p>
        )}
      </div>
      <div>
        <label
          className="mb-2 block w-fit text-sm font-medium"
          htmlFor="stay-guests"
        >
          Số khách
        </label>
        <Controller
          name="guestCount"
          control={form.control}
          render={({ field }) => (
            <Select
              id="stay-guests"
              label="Số khách"
              value={String(field.value)}
              onValueChange={(v) => field.onChange(Number(v))}
              options={Array.from({ length: capacity }, (_, i) => ({
                value: String(i + 1),
                label: i + 1 + " khách",
              }))}
            />
          )}
        />
      </div>
      <Button
        type="submit"
        variant="primary"
        className="md:mt-7"
        loading={busy}
      >
        {label}
      </Button>
    </form>
  );
}

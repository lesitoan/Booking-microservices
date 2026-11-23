"use client";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { StayDatesField } from "./stay-dates-field";
import {
  emptyStayDates,
  guestOptions,
  maxSearchGuests,
  stayDateError,
  type RoomFilters,
} from "../lib/stay-search";

const allGuests = "all";
const options = [
  { value: allGuests, label: "Tất cả sức chứa" },
  ...guestOptions(maxSearchGuests),
];

export function RoomSearchForm({
  value,
  onSearch,
}: {
  value: RoomFilters;
  onSearch: (filters: RoomFilters) => void;
}) {
  const [dates, setDates] = useState({
    checkIn: value.checkIn ?? emptyStayDates.checkIn,
    checkOut: value.checkOut ?? emptyStayDates.checkOut,
  });
  const [guests, setGuests] = useState(String(value.guestCount ?? allGuests));
  const [error, setError] = useState<string>();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const hasDates = Boolean(dates.checkIn || dates.checkOut);
    const dateError = hasDates ? stayDateError(dates) : undefined;
    setError(dateError);
    if (dateError) return;
    onSearch({
      ...(hasDates ? { checkIn: dates.checkIn, checkOut: dates.checkOut } : {}),
      guestCount: guests === allGuests ? undefined : Number(guests),
    });
  }

  return (
    <form
      className="grid gap-4 md:grid-cols-[2fr_1fr_auto] md:items-start"
      onSubmit={submit}
    >
      <StayDatesField
        value={dates}
        onChange={(next) => {
          setDates(next);
          setError(undefined);
        }}
        error={error}
        clearable
      />
      <div>
        <label
          className="mb-2 block w-fit text-sm font-medium"
          htmlFor="search-guests"
        >
          Số khách
        </label>
        <Select
          id="search-guests"
          label="Số khách"
          value={guests}
          onValueChange={setGuests}
          options={options}
        />
      </div>
      <Button type="submit" variant="primary" className="md:mt-7">
        Tìm phòng
      </Button>
    </form>
  );
}

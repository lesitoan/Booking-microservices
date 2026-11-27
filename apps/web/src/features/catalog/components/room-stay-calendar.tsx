"use client";

import { skipToken } from "@reduxjs/toolkit/query";
import { addDays, addMonths, format, parseISO, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useState } from "react";
import {
  DayButton,
  DayPicker,
  Week,
  useDayPicker,
  type WeekProps,
} from "react-day-picker";
import { useAvailabilityCalendarQuery } from "@/features/availability/api/availability-api";
import { Button } from "@/components/ui/button";
import { dateConfig } from "@/lib/config/date";
import { dateLabel } from "@/lib/format";
import {
  emptyStayDates,
  stayAdvanceDays,
  stayMaxNights,
  todayInProperty,
  type StayDates,
} from "../lib/stay-search";

const dayKey = (day: Date) => format(day, "yyyy-MM-dd");
const calendarPolling = {
  pollingInterval: 30000,
  skipPollingIfUnfocused: true,
};
const statusLabels = {
  AVAILABLE: "Còn trống",
  HELD: "Đang giữ",
  BOOKED: "Đã đặt",
};

function VisibleCalendarWeek(props: WeekProps) {
  const { getModifiers } = useDayPicker();
  if (props.week.days.every((day) => getModifiers(day).hidden)) return <></>;
  return <Week {...props} />;
}

export function useRoomStayCalendar(roomId: string, dates: StayDates) {
  const today = todayInProperty();
  const firstMonth = startOfMonth(parseISO(today));
  const lastCheckIn = dayKey(addDays(parseISO(today), stayAdvanceDays));
  const [month, setMonth] = useState(() =>
    startOfMonth(parseISO(dates.checkIn || today)),
  );
  const displayedMonth = month < firstMonth ? firstMonth : month;
  const monthStart = dayKey(displayedMonth);
  const queryFor = (fromDate: string, toDate: string) => ({
    roomId,
    fromDate,
    toDate,
    page: 1,
    pageSize: 1,
  });
  const monthQuery = useAvailabilityCalendarQuery(
    queryFor(
      monthStart < today ? today : monthStart,
      dayKey(addMonths(displayedMonth, 1)),
    ),
    calendarPolling,
  );
  const validStart = dates.checkIn >= today && dates.checkIn <= lastCheckIn;
  const lastCheckOut = validStart
    ? dayKey(addDays(parseISO(dates.checkIn), stayMaxNights))
    : "";
  const stayQuery = useAvailabilityCalendarQuery(
    validStart ? queryFor(dates.checkIn, lastCheckOut) : skipToken,
    calendarPolling,
  );
  const monthData = monthQuery.currentData?.data;
  const stayData = stayQuery.currentData?.data;
  const monthNights = new Map(
    monthData?.rooms[0]?.days.map(({ date, status }) => [date, status]),
  );
  const stayNights = new Map(
    stayData?.rooms[0]?.days.map(({ date, status }) => [date, status]),
  );

  function canStart(day: string) {
    return (
      day >= today &&
      day <= lastCheckIn &&
      monthNights.get(day) === "AVAILABLE" &&
      !!monthData?.acceptingBookings
    );
  }

  function canFinish(day: string) {
    if (!validStart || day <= dates.checkIn || day > lastCheckOut) return false;
    if (!(stayData ?? monthData)?.acceptingBookings) return false;
    for (
      let night = parseISO(dates.checkIn);
      dayKey(night) < day;
      night = addDays(night, 1)
    ) {
      const key = dayKey(night);
      const status =
        monthData && (!stayData || monthData.observedAt >= stayData.observedAt)
          ? (monthNights.get(key) ?? stayNights.get(key))
          : (stayNights.get(key) ?? monthNights.get(key));
      if (status !== "AVAILABLE") return false;
    }
    return true;
  }

  function refresh() {
    void monthQuery.refetch();
    if (validStart) void stayQuery.refetch();
  }

  return {
    today,
    firstMonth,
    displayedMonth,
    setMonth,
    canStart,
    canFinish,
    monthNights,
    refresh,
    lastMonth: startOfMonth(parseISO(lastCheckOut || lastCheckIn)),
    rangeAvailable: !!dates.checkOut && canFinish(dates.checkOut),
    rangeLoading: validStart && stayQuery.isFetching && !stayData,
    loading: monthQuery.isFetching && !monthData,
    error: monthQuery.isError || (validStart && stayQuery.isError),
    roomUnavailable: !!monthData && !monthData.rooms.length,
  };
}

export function RoomStayCalendar({
  calendar,
  dates,
  onChange,
  disabled,
}: {
  calendar: ReturnType<typeof useRoomStayCalendar>;
  dates: StayDates;
  onChange: (dates: StayDates) => void;
  disabled?: boolean;
}) {
  const choosingCheckout = !!dates.checkIn && !dates.checkOut;
  const today = parseISO(calendar.today);
  const canPickCheckout = (day: string) =>
    choosingCheckout && calendar.canFinish(day);
  return (
    <div className="space-y-3">
      <DayPicker
        locale={dateConfig.locale}
        weekStartsOn={dateConfig.weekStartsOn}
        today={today}
        hidden={{ before: today }}
        month={calendar.displayedMonth}
        startMonth={calendar.firstMonth}
        endMonth={calendar.lastMonth}
        onMonthChange={calendar.setMonth}
        disabled={(day) => {
          const key = dayKey(day);
          return (
            !!disabled ||
            (!canPickCheckout(key) &&
              (!calendar.canStart(key) ||
                (choosingCheckout && key > dates.checkIn)))
          );
        }}
        onDayClick={(day, modifiers) => {
          if (modifiers.disabled) return;
          const key = dayKey(day);
          onChange(
            canPickCheckout(key)
              ? { checkIn: dates.checkIn, checkOut: key }
              : { checkIn: key, checkOut: "" },
          );
        }}
        modifiers={{
          available: (day) =>
            calendar.monthNights.get(dayKey(day)) === "AVAILABLE",
          held: (day) => calendar.monthNights.get(dayKey(day)) === "HELD",
          booked: (day) => calendar.monthNights.get(dayKey(day)) === "BOOKED",
          selected: (day) =>
            !!dates.checkIn &&
            dayKey(day) >= dates.checkIn &&
            (dates.checkOut
              ? dayKey(day) <= dates.checkOut
              : dayKey(day) === dates.checkIn),
        }}
        classNames={{
          root: "relative",
          month_caption:
            "mb-2 flex h-9 items-center text-sm font-semibold capitalize",
          nav: "absolute right-0 top-0 flex gap-1",
          button_previous:
            "grid size-9 place-items-center border border-border disabled:opacity-30",
          button_next:
            "grid size-9 place-items-center border border-border disabled:opacity-30",
          month_grid: "w-full table-fixed border-separate border-spacing-1",
          weekday: "text-xs font-medium text-muted",
          day: "p-0 text-center text-sm",
        }}
        labels={{
          labelPrevious: () => "Tháng trước",
          labelNext: () => "Tháng sau",
          labelDayButton: (day) => {
            const key = dayKey(day);
            const status = calendar.monthNights.get(key);
            const hint =
              key === dates.checkIn
                ? "Ngày nhận phòng"
                : key === dates.checkOut || canPickCheckout(key)
                  ? "Ngày trả phòng"
                  : "";
            return [dateLabel(key), status && statusLabels[status], hint]
              .filter(Boolean)
              .join(", ");
          },
        }}
        components={{
          Week: VisibleCalendarWeek,
          Chevron: ({ orientation }) =>
            orientation === "left" ? (
              <ChevronLeft size={16} aria-hidden />
            ) : (
              <ChevronRight size={16} aria-hidden />
            ),
          DayButton: ({ modifiers, children, className, ...props }) => {
            const color = modifiers.selected
              ? "bg-primary text-primary-foreground"
              : modifiers.held
                ? "bg-warning-bg text-warning"
                : modifiers.booked
                  ? "bg-gray-200 text-gray-600"
                  : modifiers.available
                    ? "bg-primary-light text-primary"
                    : "text-muted";
            return (
              <DayButton
                {...props}
                modifiers={modifiers}
                title={props["aria-label"]}
                className={`flex min-h-9 w-full flex-wrap items-center justify-center gap-0.5 border border-transparent hover:enabled:border-primary focus-visible:outline-primary ${color} ${className ?? ""}`}
              >
                {children}
                {(modifiers.booked || modifiers.held) && (
                  <X size={11} aria-hidden />
                )}
              </DayButton>
            );
          },
        }}
      />
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        <span>
          <span className="mr-1 inline-block size-2.5 bg-primary-light" />
          Còn trống
        </span>
        <span>
          <span className="mr-1 inline-block size-2.5 bg-gray-200" />
          Đã đặt
        </span>
        <span>
          <span className="mr-1 inline-block size-2.5 bg-warning-bg" />
          Đang giữ
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-live="polite" className="text-sm text-muted">
          {calendar.loading
            ? "Đang tải lịch phòng..."
            : calendar.roomUnavailable
              ? "Phòng này hiện không nhận đặt mới."
              : dates.checkOut
                ? dateLabel(dates.checkIn) + " → " + dateLabel(dates.checkOut)
                : choosingCheckout
                  ? "Nhận " +
                    dateLabel(dates.checkIn) +
                    ". Chọn ngày trả phòng."
                  : "Chọn ngày nhận phòng."}
        </p>
        {dates.checkIn && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(emptyStayDates)}
            className="text-xs text-primary underline underline-offset-2 disabled:opacity-50"
          >
            Xóa ngày đã chọn
          </button>
        )}
      </div>
      {calendar.error && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="alert" className="text-sm text-warning">
            Chưa tải được lịch phòng.
          </p>
          <Button type="button" onClick={calendar.refresh}>
            Tải lại lịch
          </Button>
        </div>
      )}
    </div>
  );
}

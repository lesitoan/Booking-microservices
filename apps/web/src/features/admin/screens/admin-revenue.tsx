"use client";

import { useState, type FormEvent } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import {
  differenceInCalendarDays,
  format,
  parseISO,
  startOfWeek,
} from "date-fns";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-range-picker";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { todayInProperty } from "@/features/catalog/lib/stay-search";
import { dateLabel, money } from "@/lib/format";
import {
  type Revenue,
  type RevenueQuery,
  useAdminRevenueQuery,
} from "../api/admin-revenue-api";
import { AdminData, AdminHeading, AdminTable } from "../components/admin-ui";

const presets = [
  { value: "today", label: "Hôm nay" },
  { value: "week", label: "Tuần này" },
  { value: "month", label: "Tháng này" },
  { value: "custom", label: "Tùy chọn" },
] as const;
type Preset = (typeof presets)[number]["value"];
type Range = Pick<RevenueQuery, "fromDate" | "toDate">;

const grouping = [
  { value: "day", label: "Theo ngày" },
  { value: "week", label: "Theo tuần" },
  { value: "month", label: "Theo tháng" },
];

const metrics = [
  { key: "grossAmount", label: "Doanh thu gộp" },
  { key: "refundDueAmount", label: "Tiền hoàn đã duyệt" },
  { key: "refundedAmount", label: "Tiền đã hoàn" },
  { key: "netAmount", label: "Doanh thu ròng" },
] as const;

function presetRange(preset: Exclude<Preset, "custom">, today: string): Range {
  const fromDate =
    preset === "week"
      ? format(startOfWeek(parseISO(today), { weekStartsOn: 1 }), "yyyy-MM-dd")
      : preset === "month"
        ? today.slice(0, 7) + "-01"
        : today;
  return { fromDate, toDate: today };
}

function periodLabel(day: string, groupBy: RevenueQuery["groupBy"]) {
  if (groupBy === "month")
    return day.slice(0, 7).split("-").reverse().join("/");
  return groupBy === "week" ? "Tuần từ " + dateLabel(day) : dateLabel(day);
}

export function AdminRevenue() {
  const [preset, setPreset] = useState<Preset>("month");
  const [groupBy, setGroupBy] = useState<RevenueQuery["groupBy"]>("day");
  const [customRange, setCustomRange] = useState<Range>(() =>
    presetRange("month", todayInProperty()),
  );
  const [appliedRange, setAppliedRange] = useState<Range | null>(null);
  const [error, setError] = useState("");
  const range =
    preset === "custom" ? appliedRange : presetRange(preset, todayInProperty());
  const revenue = useAdminRevenueQuery(
    range ? { ...range, groupBy } : skipToken,
    {
      pollingInterval: 15000,
      skipPollingIfUnfocused: true,
    },
  );

  function applyRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const days = differenceInCalendarDays(
      parseISO(customRange.toDate),
      parseISO(customRange.fromDate),
    );
    if (!(days >= 0 && days < 366)) {
      setError(
        "Chọn khoảng từ 1 đến 366 ngày. Ngày kết thúc phải từ ngày bắt đầu trở đi.",
      );
      return;
    }
    setError("");
    setAppliedRange(customRange);
  }

  return (
    <>
      <AdminHeading
        title="Thống kê doanh thu"
        action={
          range && (
            <Button
              loading={revenue.isFetching}
              onClick={() => void revenue.refetch()}
            >
              <RefreshCw aria-hidden size={16} /> Tải lại
            </Button>
          )
        }
      />
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl
              label="Khoảng thống kê"
              value={preset}
              options={presets}
              onChange={(value) => {
                setError("");
                setPreset(value);
              }}
            />
            <div className="min-w-40">
              <Select
                label="Gộp doanh thu"
                value={groupBy}
                options={grouping}
                onValueChange={(value) =>
                  setGroupBy(value as RevenueQuery["groupBy"])
                }
              />
            </div>
          </div>
          {preset === "custom" && (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={applyRange}
            >
              <div className="grid gap-1.5 text-sm">
                <span>Từ ngày</span>
                <DatePicker
                  label="Từ ngày"
                  value={customRange.fromDate}
                  onChange={(fromDate) =>
                    setCustomRange((current) => ({ ...current, fromDate }))
                  }
                />
              </div>
              <div className="grid gap-1.5 text-sm">
                <span>Đến ngày</span>
                <DatePicker
                  label="Đến ngày"
                  value={customRange.toDate}
                  onChange={(toDate) =>
                    setCustomRange((current) => ({ ...current, toDate }))
                  }
                />
              </div>
              <Button type="submit" variant="primary">
                Áp dụng
              </Button>
            </form>
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <p className="text-sm text-muted">
            Tính theo ngày tạo đơn, giờ Việt Nam. Khi đơn hủy hoàn tất, khoản
            hoàn đã duyệt được trừ vào ngày tạo đơn.
          </p>
          {range && (
            <p className="text-sm font-medium">
              Kỳ báo cáo {dateLabel(range.fromDate)} – {dateLabel(range.toDate)}
            </p>
          )}
        </Card>
        {!range ? (
          <Card>
            <p className="text-sm text-muted">
              Áp dụng khoảng ngày để tải báo cáo.
            </p>
          </Card>
        ) : (
          <AdminData
            data={revenue.currentData}
            error={revenue.error}
            retry={revenue.refetch}
          >
            {(data) => <RevenueResults data={data} />}
          </AdminData>
        )}
      </div>
    </>
  );
}

function RevenueResults({ data }: { data: Revenue }) {
  const { totals, periods, groupBy } = data;
  const maxNet = periods.reduce((max, row) => {
    const value = BigInt(row.netAmount);
    return value > max ? value : max;
  }, 0n);

  return (
    <>
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(({ key, label }) => (
          <Card
            key={key}
            className={key === "netAmount" ? "border-primary" : undefined}
          >
            <dt className="text-sm font-medium text-muted">{label}</dt>
            <dd className="mt-2 text-xl font-semibold text-primary tabular-nums">
              {money(totals[key])}
            </dd>
          </Card>
        ))}
      </dl>
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Biểu đồ doanh thu ròng</h2>
        {maxNet > 0n ? (
          <ul className="max-h-72 space-y-3 overflow-auto pr-2">
            {periods.map((period) => {
              const width =
                Number((BigInt(period.netAmount) * 10000n) / maxNet) / 100;
              return (
                <li
                  key={period.periodStart}
                  className="grid grid-cols-[minmax(5.4rem,auto)_minmax(0,1fr)] items-center gap-x-3 gap-y-1 text-xs sm:grid-cols-[9rem_minmax(0,1fr)_8rem] sm:text-sm"
                >
                  <span className="tabular-nums text-muted">
                    {periodLabel(period.periodStart, groupBy)}
                  </span>
                  <div
                    aria-hidden
                    className="order-last h-3 bg-primary-light sm:order-none"
                  >
                    <div
                      className="h-full bg-primary"
                      style={{ width: width + "%" }}
                    />
                  </div>
                  <span className="text-right font-medium tabular-nums">
                    {money(period.netAmount)}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">
            Doanh thu ròng bằng 0 trong kỳ này.
          </p>
        )}
      </Card>
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Chi tiết theo kỳ</h2>
        <p className="text-sm text-muted">
          {totals.bookingCount} đơn đã xác nhận · {totals.cancelledCount} đơn đã
          hủy sau xác nhận
        </p>
        <AdminTable
          columns={[
            "Kỳ",
            "Đơn xác nhận",
            "Đơn hủy",
            ...metrics.map(({ label }) => label),
          ]}
        >
          {periods.map((period) => (
            <tr
              key={period.periodStart}
              className="whitespace-nowrap tabular-nums"
            >
              <td className="font-medium">
                {periodLabel(period.periodStart, groupBy)}
              </td>
              <td>{period.bookingCount}</td>
              <td>{period.cancelledCount}</td>
              {metrics.map(({ key }) => (
                <td key={key}>{money(period[key])}</td>
              ))}
            </tr>
          ))}
        </AdminTable>
      </Card>
    </>
  );
}

"use client";
import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-range-picker";
import { ApiError } from "@/components/feedback/api-error";
import { todayInProperty } from "@/features/catalog/lib/stay-search";
import { dateLabel, money } from "@/lib/format";
import {
  useAdminPricesQuery,
  useUpdateAdminPricesMutation,
  type DateRange,
  type VersionedRoom,
} from "../api/admin-catalog-api";
import { AdminData, AdminTable, Feedback, Field } from "./admin-ui";
import { rangeDays, shiftDay } from "../lib/admin-dates";

export function RoomPrices({ room }: { room: VersionedRoom }) {
  const [range, setRange] = useState(() => {
    const fromDate = todayInProperty();
    return { fromDate, toDate: shiftDay(fromDate, 7) };
  });
  const [draft, setDraft] = useState(range);
  const [amount, setAmount] = useState("");
  const [notice, setNotice] = useState("");
  const [validation, setValidation] = useState("");
  const [clearing, setClearing] = useState(false);
  const query = useAdminPricesQuery({ id: room.id, ...range });
  const [save, mutation] = useUpdateAdminPricesMutation();
  const pendingDates =
    draft.fromDate !== range.fromDate || draft.toDate !== range.toDate;

  function showRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const days = rangeDays(draft);
    if (!Number.isFinite(days) || days < 1 || days > 90) {
      setValidation("Chọn khoảng từ 1 đến 90 đêm.");
      return;
    }
    setValidation("");
    setNotice("");
    setClearing(false);
    mutation.reset();
    setRange(draft);
  }

  function changeDate(key: keyof DateRange, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setClearing(false);
    setNotice("");
  }

  async function update(version: number, value?: string) {
    if (mutation.isLoading || pendingDates) return;
    setNotice("");
    try {
      const data = await save({
        id: room.id,
        ...range,
        version,
        amount: value,
      }).unwrap();
      setClearing(false);
      setNotice(
        value === undefined
          ? "Đã xóa giá riêng trong khoảng đã chọn."
          : "Đã cập nhật giá riêng cho " +
              (data.affectedDays ?? rangeDays(range)) +
              " đêm.",
      );
    } catch {
      /* Giữ dữ liệu đã nhập để sửa hoặc thử lại. */
    }
  }

  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={showRange}>
        <Field label="Từ ngày">
          <DatePicker
            label="Từ ngày"
            value={draft.fromDate}
            disabled={mutation.isLoading}
            onChange={(value) => changeDate("fromDate", value)}
          />
        </Field>
        <Field label="Đến ngày (không tính đêm này)">
          <DatePicker
            label="Đến ngày (không tính đêm này)"
            value={draft.toDate}
            disabled={mutation.isLoading}
            onChange={(value) => changeDate("toDate", value)}
          />
        </Field>
        <Button className="ml-auto" type="submit" disabled={mutation.isLoading}>
          Xem giá
        </Button>
      </form>
      {validation && (
        <p role="alert" className="text-sm text-danger">
          {validation}
        </p>
      )}
      <AdminData
        data={query.currentData}
        error={query.error}
        retry={query.refetch}
      >
        {(prices) => (
          <div className="space-y-4">
            <p className="text-sm">
              Giá cơ sở mỗi đêm <strong>{money(prices.basePrice)}</strong>
            </p>
            {prices.overrides.length ? (
              <div className="max-h-60 overflow-auto rounded-lg border border-border-strong">
                <AdminTable columns={["Ngày", "Giá riêng"]}>
                  {prices.overrides.map(({ date, amount }) => (
                    <tr key={date}>
                      <td>{dateLabel(date)}</td>
                      <td>{money(amount)}</td>
                    </tr>
                  ))}
                </AdminTable>
              </div>
            ) : (
              <p className="text-sm text-muted">
                Khoảng đang xem áp dụng giá cơ sở.
              </p>
            )}
            {pendingDates && (
              <p className="text-sm text-muted">
                Bấm Xem giá để áp dụng khoảng ngày mới.
              </p>
            )}
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void update(prices.version, amount);
              }}
            >
              <Field label="Giá riêng mỗi đêm (VND)">
                <Input
                  inputMode="numeric"
                  pattern="[1-9][0-9]{0,11}"
                  maxLength={12}
                  required
                  value={amount}
                  disabled={mutation.isLoading}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </Field>
              <div className="ml-auto flex flex-wrap justify-end gap-2">
                <Button
                  variant="danger"
                  disabled={
                    pendingDates ||
                    !prices.overrides.length ||
                    mutation.isLoading
                  }
                  onClick={() => setClearing(true)}
                >
                  Xóa giá riêng
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={mutation.isLoading && !clearing}
                  disabled={pendingDates || clearing}
                >
                  Lưu giá
                </Button>
              </div>
            </form>
            {clearing && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-warning-bg p-3 text-sm text-warning">
                <span className="mr-auto">
                  Đưa các đêm trong khoảng đang xem về giá cơ sở?
                </span>
                <div className="ml-auto flex flex-wrap justify-end gap-2">
                  <Button
                    size="sm"
                    onClick={() => setClearing(false)}
                    disabled={mutation.isLoading}
                  >
                    Giữ lại
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={mutation.isLoading}
                    onClick={() => void update(prices.version)}
                  >
                    Xác nhận xóa
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </AdminData>
      <ApiError error={mutation.error} />
      {mutation.error ? (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => void query.refetch()}>
            Tải lại bảng giá
          </Button>
        </div>
      ) : null}
      {notice && <Feedback>{notice}</Feedback>}
    </div>
  );
}

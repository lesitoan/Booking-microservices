"use client";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
} from "lucide-react";
import { SectionHeading } from "./section-heading";
import { useAvailabilityCalendar } from "@/features/availability/hooks/use-availability-calendar";
import { AvailabilityTable } from "@/features/availability/components/availability-table";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Pagination } from "@/components/ui/pagination";
import { Loading, Empty, QueryError } from "@/components/feedback/query-state";
export function HomeAvailability() {
  const model = useAvailabilityCalendar();
  return (
    <section
      id="lich-phong"
      className="space-y-6 border-t border-border-strong py-12 sm:py-16"
    >
      <SectionHeading
        title="Lịch phòng tại Làng Lá"
        action={
          <SegmentedControl
            label="Chế độ xem lịch phòng"
            value={model.view}
            onChange={model.setView}
            options={[
              { value: "week", label: "Tuần" },
              { value: "month", label: "Tháng" },
            ]}
          />
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <CalendarDays size={21} className="text-primary" aria-hidden />
          <h3 className="font-semibold">{model.title}</h3>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Tải lại lịch phòng"
            loading={model.query.isFetching}
            onClick={() => void model.query.refetch()}
          >
            <RefreshCw />
          </Button>
          <Button onClick={model.today}>Hôm nay</Button>
          <Button
            size="icon"
            aria-label={model.view === "month" ? "Tháng trước" : "Tuần trước"}
            disabled={!model.canGoBack}
            onClick={model.previous}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="icon"
            aria-label={model.view === "month" ? "Tháng sau" : "Tuần sau"}
            onClick={model.next}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
        <span className="flex items-center gap-2">
          <span
            className="size-4 border border-primary/20 bg-primary-light"
            aria-hidden
          />
          Còn trống
        </span>
        <span className="flex items-center gap-2">
          <span
            className="grid size-4 place-items-center bg-gray-200 text-gray-600"
            aria-hidden
          >
            <X size={12} />
          </span>
          Không khả dụng
        </span>
        <span className="flex items-center gap-2">
          <span
            className="grid size-4 place-items-center border border-warning/20 bg-warning-bg text-warning"
            aria-hidden
          >
            <X size={12} />
          </span>
          Đang được giữ
        </span>
      </div>
      {model.query.error ? (
        <QueryError error={model.query.error} retry={model.query.refetch} />
      ) : !model.data ? (
        <Loading label="Đang tải lịch phòng..." />
      ) : model.data.data.rooms.length ? (
        <AvailabilityTable
          key={model.data.data.fromDate}
          calendar={model.data.data}
        />
      ) : (
        <Empty title="Chưa có phòng trong lịch này">
          Chọn trang khác hoặc quay lại sau.
        </Empty>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
        <p className="max-w-2xl leading-6 text-pretty">
          Mỗi ô là một đêm. Chọn ô còn trống để xem phòng và lấy báo giá. Phòng
          chỉ được giữ sau khi yêu cầu đặt được chấp nhận.
        </p>
        <span className="lg:hidden">Vuốt ngang bảng để xem thêm phòng →</span>
        {model.data && (
          <span>
            Cập nhật{" "}
            {new Intl.DateTimeFormat("vi-VN", {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: model.data.data.timezone,
            }).format(new Date(model.data.data.observedAt))}
          </span>
        )}
      </div>
      {model.data && (
        <Pagination
          page={model.page}
          pageSize={model.data.meta.pageSize}
          total={model.data.meta.total}
          onChange={model.setPage}
          label="Phân trang lịch phòng"
        />
      )}
    </section>
  );
}

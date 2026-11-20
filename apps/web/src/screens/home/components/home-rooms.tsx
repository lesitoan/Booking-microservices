"use client";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SectionHeading } from "./section-heading";
import { useCatalog } from "@/screens/catalog/use-catalog";
import { RoomCard } from "@/features/catalog/components/room-card";
import { StaySearchForm } from "@/features/catalog/components/stay-search-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loading, Empty, QueryError } from "@/components/feedback/query-state";
export function HomeRooms() {
  const model = useCatalog();
  const property = model.property.data;
  const rooms = model.rooms.currentData;
  return (
    <section id="phong-nghi" className="space-y-6 py-12 sm:py-16">
      <SectionHeading
        eyebrow="Không gian của bạn"
        title="Chọn phòng cho chuyến đi"
        description={
          model.stay
            ? "Những căn phòng phù hợp với kỳ lưu trú bạn đã chọn."
            : "Từ những chuyến đi một mình đến kỳ nghỉ cùng người thân, tìm căn phòng phù hợp với bạn."
        }
        action={
          <Link
            href="/#lich-phong"
            className={buttonVariants({ variant: "ghost" })}
          >
            Xem lịch phòng <ArrowUpRight aria-hidden />
          </Link>
        }
      />
      <div className="rounded-xl border border-border-strong bg-surface p-5">
        <StaySearchForm
          key={model.query}
          value={model.stay}
          onSubmit={model.search}
          capacity={10}
        />
      </div>
      {property && !property.acceptingBookings && (
        <Badge tone="warning">Homestay tạm ngừng nhận đặt phòng mới</Badge>
      )}
      {model.hasInvalidFilters && (
        <p role="alert" className="text-sm text-danger">
          Ngày trong đường dẫn chưa hợp lệ. Chọn lại kỳ lưu trú để tiếp tục.
        </p>
      )}
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <span>
          {model.stay
            ? "Giá chính xác nằm trong báo giá theo ngày."
            : "Giá cơ sở mỗi đêm · Chọn ngày để kiểm tra phòng trống"}
        </span>
        <span className="shrink-0">{model.total ?? "—"} phòng</span>
      </div>
      {model.rooms.error && !rooms ? (
        <QueryError error={model.rooms.error} retry={model.rooms.refetch} />
      ) : !rooms ? (
        <Loading />
      ) : model.items.length ? (
        <div
          id="danh-sach-phong"
          aria-busy={model.rooms.isFetching}
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {model.items.map((room) => (
            <RoomCard key={room.id} room={room} query={model.query} />
          ))}
        </div>
      ) : (
        <Empty title="Chưa có phòng phù hợp">
          Thử đổi ngày lưu trú hoặc số khách.
        </Empty>
      )}
      {model.rooms.error && rooms && (
        <QueryError
          error={model.rooms.error}
          retry={
            model.rooms.isFetchNextPageError
              ? model.rooms.fetchNextPage
              : model.rooms.refetch
          }
        />
      )}
      {rooms && model.items.length > 0 && (
        <div className="flex flex-col items-center gap-2">
          <p role="status" className="text-sm text-muted">
            Đang hiển thị {model.items.length} / {model.total} phòng
          </p>
          {model.rooms.hasNextPage && (
            <Button
              variant="ghost"
              className="text-primary underline underline-offset-4"
              loading={model.rooms.isFetchingNextPage}
              disabled={model.rooms.isFetching}
              onClick={model.loadMore}
              aria-controls="danh-sach-phong"
            >
              {model.rooms.isFetchingNextPage ? "Đang tải thêm…" : "Xem thêm"}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

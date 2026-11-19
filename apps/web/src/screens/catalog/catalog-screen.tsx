"use client";
import { MapPin } from "lucide-react";
import { useCatalog } from "./use-catalog";
import { RoomCard } from "@/features/catalog/components/room-card";
import { StaySearchForm } from "@/features/catalog/components/stay-search-form";
import { Pagination } from "@/components/ui/pagination";
import { Card } from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";
import { Loading, Empty, QueryError } from "@/components/feedback/query-state";
export function CatalogScreen() {
  const model = useCatalog();
  const property = model.property.data;
  return (
    <main className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-6 sm:py-10">
      <section className="space-y-3">
        <p className="text-sm font-medium text-primary">
          {property?.name || "Nhà nghỉ An Nhiên"}
        </p>
        <h1 className="max-w-2xl text-balance text-3xl font-semibold leading-tight sm:text-4xl">
          Chọn căn phòng cho kỳ nghỉ của bạn
        </h1>
        {property && (
          <p className="flex items-center gap-2 text-sm text-muted">
            <MapPin size={16} aria-hidden />
            {property.address} · {property.city}
          </p>
        )}
        <p className="max-w-2xl text-sm text-muted">{property?.description}</p>
        {property && !property.acceptingBookings && (
          <Badge tone="warning">Cơ sở tạm ngừng nhận đặt phòng mới</Badge>
        )}
      </section>
      <Card>
        <StaySearchForm
          key={model.query}
          value={model.stay}
          onSubmit={model.search}
        />
      </Card>
      {model.hasInvalidFilters && (
        <p role="alert" className="text-sm text-danger">
          Khoảng ngày trong đường dẫn chưa hợp lệ. Chọn lại ngày để tìm phòng.
        </p>
      )}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">
            {model.stay ? "Phòng theo kỳ lưu trú" : "Khám phá phòng"}
          </h2>
          <span className="text-sm text-muted">
            {model.rooms.data?.meta.total ?? "—"} phòng
          </span>
        </div>
        {!model.stay && (
          <p className="text-sm text-muted">
            Giá cơ sở mỗi đêm. Chọn ngày để kiểm tra phòng trống và lấy giá
            chính xác.
          </p>
        )}
        {model.rooms.isFetching ? (
          <Loading />
        ) : model.rooms.error ? (
          <QueryError error={model.rooms.error} retry={model.rooms.refetch} />
        ) : model.rooms.data?.data.rooms.length ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {model.rooms.data.data.rooms.map((room) => (
              <RoomCard key={room.id} room={room} query={model.query} />
            ))}
          </div>
        ) : (
          <Empty title="Chưa có phòng phù hợp">
            Thử đổi ngày lưu trú hoặc số khách.
          </Empty>
        )}
        {model.stay && model.rooms.data && (
          <p className="text-xs text-muted">
            Tình trạng trống có thể thay đổi. Phòng chỉ được giữ sau khi máy chủ
            chấp nhận yêu cầu đặt.
          </p>
        )}
        {model.rooms.data && (
          <Pagination
            page={model.page}
            pageSize={12}
            total={model.rooms.data.meta.total}
            onChange={model.setPage}
            label="Phân trang phòng"
          />
        )}
      </section>
    </main>
  );
}

"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Users } from "lucide-react";
import {
  useRoomQuery,
  usePropertyQuery,
} from "@/features/catalog/api/catalog-api";
import { RoomGallery } from "@/features/catalog/components/room-gallery";
import { QuotePanel } from "@/features/catalog/components/quote-panel";
import {
  parseRoomFilters,
  roomFilterParams,
} from "@/features/catalog/lib/stay-search";
import { Loading, QueryError } from "@/components/feedback/query-state";
import { Badge } from "@/components/ui/badge";
import { money } from "@/lib/format";
export function RoomScreen({ id }: { id: string }) {
  const params = useSearchParams();
  const { filters } = parseRoomFilters(params);
  const query = roomFilterParams(filters).toString();
  const room = useRoomQuery(id);
  const property = usePropertyQuery();
  if (room.isLoading) return <Loading />;
  if (!room.data || room.error)
    return (
      <main className="mx-auto max-w-7xl p-6">
        <QueryError error={room.error} retry={room.refetch} />
      </main>
    );
  const value = room.data;
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6">
      <Link
        href={"/" + (query ? "?" + query : "") + "#phong-nghi"}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-muted"
      >
        <ArrowLeft size={16} aria-hidden />
        Danh sách phòng
      </Link>
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold">Phòng {value.code}</h1>
        <Badge>
          <Users size={14} aria-hidden />
          Tối đa {value.capacity} khách
        </Badge>
      </div>
      <div className="grid gap-7 lg:grid-cols-[1.4fr_1fr]">
        <section className="min-w-0 space-y-6">
          <RoomGallery
            key={value.id}
            imageUrls={value.imageUrls}
            code={value.code}
          />
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">Không gian của bạn</h2>
            <p className="whitespace-pre-line text-sm leading-7 text-muted">
              {value.description}
            </p>
          </div>
          <div className="space-y-4">
            <h2 className="text-xl font-semibold">Tiện nghi</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {value.amenities.map((item) => (
                <li key={item} className="flex items-center gap-2 text-sm">
                  <Check size={16} className="text-primary" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-sm text-muted">
            Giá cơ sở từ{" "}
            <strong className="whitespace-nowrap text-foreground">
              {money(value.basePrice)}
            </strong>{" "}
            / đêm. Giá theo ngày nằm trong báo giá.
          </p>
        </section>
        <aside className="min-w-0">
          <QuotePanel
            key={value.id + ":" + query}
            room={value}
            initialFilters={filters}
            acceptingBookings={property.data?.acceptingBookings ?? false}
          />
        </aside>
      </div>
    </main>
  );
}

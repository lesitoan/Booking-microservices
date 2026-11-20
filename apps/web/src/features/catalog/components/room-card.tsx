import Link from "next/link";
import { Users, ArrowUpRight, Images } from "lucide-react";
import type { Room } from "../api/catalog-api";
import { RoomPhoto } from "./room-photo";
import { money } from "@/lib/format";
export function RoomCard({ room, query }: { room: Room; query: string }) {
  const href = "/rooms/" + room.id + (query ? "?" + query : "");
  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border-strong bg-surface">
      <Link
        href={href}
        aria-label={"Xem phòng " + room.code}
        className="relative block"
      >
        <RoomPhoto url={room.imageUrls[0]} code={room.code} />
        {room.imageUrls.length > 0 && (
          <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs font-medium">
            <Images size={12} aria-hidden />
            {room.imageUrls.length} ảnh
          </span>
        )}
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs font-medium">
          <Users size={12} aria-hidden />
          {room.capacity} khách
        </span>
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="text-lg font-semibold">
          <Link
            href={href}
            className="inline-flex min-h-9 items-center hover:text-primary"
          >
            Phòng {room.code}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-muted">
          {room.description}
        </p>
        <p className="mt-3 text-xs text-muted">
          {room.amenities.join(" · ") || "Thông tin tiện nghi đang cập nhật"}
        </p>
        <div className="mt-5">
          <p className="text-xs text-muted">Giá cơ sở / đêm</p>
          <p className="mt-1 whitespace-nowrap text-lg font-semibold tabular-nums">
            {money(room.basePrice)}
          </p>
        </div>
        <Link
          href={href}
          className="mt-4 inline-flex min-h-11 items-center justify-between gap-2 border-t border-border-strong pt-3 text-sm font-medium text-primary"
        >
          Xem phòng và đặt chỗ <ArrowUpRight size={16} aria-hidden />
        </Link>
      </div>
    </article>
  );
}

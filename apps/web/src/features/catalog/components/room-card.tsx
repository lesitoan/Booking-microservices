import Link from "next/link";
import { Users } from "lucide-react";
import type { Room } from "../api/catalog-api";
import { RoomPhoto } from "./room-photo";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { money } from "@/lib/format";
export function RoomCard({ room, query }: { room: Room; query: string }) {
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-surface">
      <RoomPhoto url={room.imageUrls[0]} code={room.code} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Phòng {room.code}</h3>
          <Badge>
            <Users size={12} aria-hidden />
            {room.capacity} khách
          </Badge>
        </div>
        <p className="line-clamp-2 min-h-10 text-sm text-muted">
          {room.description}
        </p>
        <p className="truncate text-xs text-muted">
          {room.amenities.join(" · ") || "Tiện nghi đang cập nhật"}
        </p>
        <p className="mt-auto text-lg font-semibold tabular-nums">
          {money(room.basePrice)}
          <span className="ml-1 text-xs font-normal text-muted">/ đêm</span>
        </p>
        <Link
          href={"/rooms/" + room.id + (query ? "?" + query : "")}
          className={buttonVariants({ variant: "outline" })}
        >
          Xem phòng
        </Link>
      </div>
    </article>
  );
}

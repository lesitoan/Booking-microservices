"use client";
import { useRouter, useSearchParams } from "next/navigation";
import {
  usePropertyQuery,
  useRoomFeedInfiniteQuery,
} from "@/features/catalog/api/catalog-api";
import {
  parseStay,
  stayParams,
  type StaySearch,
} from "@/features/catalog/lib/stay-search";
export function useCatalog() {
  const params = useSearchParams();
  const router = useRouter();
  const parsed = parseStay(params);
  const stay = parsed.success ? parsed.data : undefined;
  const property = usePropertyQuery();
  const rooms = useRoomFeedInfiniteQuery(stay ?? {});
  const pages = rooms.currentData?.pages;
  const items = Array.from(
    new Map(
      pages?.flatMap((page) => page.data.rooms).map((room) => [room.id, room]),
    ).values(),
  );
  const total = pages?.at(-1)?.meta.total;
  const query = stay ? stayParams(stay) : "";
  const hasInvalidFilters =
    !!(params.get("checkIn") || params.get("checkOut")) && !parsed.success;
  return {
    property,
    rooms,
    stay,
    query,
    items,
    total,
    hasInvalidFilters,
    loadMore: () => {
      if (rooms.hasNextPage && !rooms.isFetching) void rooms.fetchNextPage();
    },
    search: (v: StaySearch) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of new URLSearchParams(stayParams(v)))
        next.set(key, value);
      next.delete("page");
      next.delete("calendarPage");
      next.set("calendarDate", v.checkIn);
      router.push("/?" + next.toString() + "#phong-nghi");
    },
  };
}

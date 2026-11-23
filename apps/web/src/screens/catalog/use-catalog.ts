"use client";
import { useRouter, useSearchParams } from "next/navigation";
import {
  usePropertyQuery,
  useRoomFeedInfiniteQuery,
} from "@/features/catalog/api/catalog-api";
import {
  parseRoomFilters,
  roomFilterParams,
  type RoomFilters,
} from "@/features/catalog/lib/stay-search";
export function useCatalog() {
  const params = useSearchParams();
  const router = useRouter();
  const { filters, invalidDates, invalidGuests } = parseRoomFilters(params);
  const property = usePropertyQuery();
  const rooms = useRoomFeedInfiniteQuery(filters);
  const pages = rooms.currentData?.pages;
  const items = Array.from(
    new Map(
      pages?.flatMap((page) => page.data.rooms).map((room) => [room.id, room]),
    ).values(),
  );
  const total = pages?.at(-1)?.meta.total;
  const query = roomFilterParams(filters).toString();
  return {
    property,
    rooms,
    filters,
    query,
    items,
    total,
    invalidDates,
    invalidGuests,
    loadMore: () => {
      if (rooms.hasNextPage && !rooms.isFetching) void rooms.fetchNextPage();
    },
    search: (nextFilters: RoomFilters) => {
      const next = new URLSearchParams(params.toString());
      for (const key of ["checkIn", "checkOut", "guestCount"]) next.delete(key);
      for (const [key, value] of roomFilterParams(nextFilters))
        next.set(key, value);
      next.delete("page");
      if (nextFilters.checkIn) {
        next.delete("calendarPage");
        next.set("calendarDate", nextFilters.checkIn);
      }
      const queryString = next.toString();
      router.push("/" + (queryString ? "?" + queryString : "") + "#phong-nghi");
    },
  };
}

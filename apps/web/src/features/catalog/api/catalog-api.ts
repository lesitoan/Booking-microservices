import { baseApi } from "@/store/api/base-api";
import type { components } from "@/types/api.generated";
export type Property = components["schemas"]["inventory_Property"];
export type Room = components["schemas"]["inventory_Room"];
export type Quote = components["schemas"]["inventory_Quote"];
export type Search = {
  checkIn?: string;
  checkOut?: string;
  guestCount?: number;
  page?: number;
  pageSize?: number;
};
export type Meta = {
  page: number;
  pageSize: number;
  total: number;
  correlationId: string;
};
export const catalogApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    property: build.query<Property, void>({
      query: () => "/property",
      transformResponse: (response: { data: Property }) => response.data,
      providesTags: ["Property"],
    }),
    rooms: build.query<
      { data: { rooms: Room[]; availabilityCheckedAt?: string }; meta: Meta },
      Search
    >({
      query: (params) => ({ url: "/rooms", params }),
      providesTags: ["Rooms"],
    }),
    roomFeed: build.infiniteQuery<
      { data: { rooms: Room[]; availabilityCheckedAt?: string }; meta: Meta },
      Omit<Search, "page" | "pageSize">,
      number
    >({
      infiniteQueryOptions: {
        initialPageParam: 1,
        getNextPageParam: (lastPage) =>
          lastPage.meta.page * lastPage.meta.pageSize < lastPage.meta.total
            ? lastPage.meta.page + 1
            : undefined,
      },
      query: ({ queryArg, pageParam }) => ({
        url: "/rooms",
        params: { ...queryArg, page: pageParam, pageSize: 4 },
      }),
      providesTags: ["Rooms"],
    }),
    room: build.query<Room, string>({
      query: (id) => "/rooms/" + id,
      transformResponse: (response: { data: Room }) => response.data,
      providesTags: ["Rooms"],
    }),
    quote: build.mutation<
      Quote,
      { roomId: string; checkIn: string; checkOut: string; guestCount: number }
    >({
      query: (body) => ({ url: "/quotes", method: "POST", body }),
      transformResponse: (response: { data: Quote }) => response.data,
    }),
  }),
});
export const {
  usePropertyQuery,
  useRoomsQuery,
  useRoomFeedInfiniteQuery,
  useRoomQuery,
  useQuoteMutation,
} = catalogApi;

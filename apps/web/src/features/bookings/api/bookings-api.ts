import { baseApi } from "@/store/api/base-api";
import type { components } from "@/types/api.generated";
import type { Meta } from "@/features/catalog/api/catalog-api";
export type Booking = components["schemas"]["booking_Booking"];
export type Accepted = components["schemas"]["booking_BookingAccepted"];
export const bookingsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    bookingFeed: build.infiniteQuery<
      { data: Booking[]; meta: Meta },
      { state?: string },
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
        url: "/bookings",
        params: { ...queryArg, page: pageParam, pageSize: 5 },
      }),
      providesTags: ["Bookings"],
    }),
    booking: build.query<Booking, string>({
      query: (id) => "/bookings/" + id,
      transformResponse: (response: { data: Booking }) => response.data,
      providesTags: ["Bookings"],
    }),
    createBooking: build.mutation<Accepted, { quoteId: string; key: string }>({
      query: ({ quoteId, key }) => ({
        url: "/bookings",
        method: "POST",
        body: { quoteId },
        headers: { "Idempotency-Key": key },
      }),
      transformResponse: (response: { data: Accepted }) => response.data,
      invalidatesTags: ["Bookings", "Rooms"],
    }),
    bookingAction: build.mutation<
      Accepted,
      { id: string; action: "pay" | "cancel"; key: string }
    >({
      query: ({ id, action, key }) => ({
        url: "/bookings/" + id + "/" + action,
        method: "POST",
        body: {},
        headers: { "Idempotency-Key": key },
      }),
      transformResponse: (response: { data: Accepted }) => response.data,
      invalidatesTags: ["Bookings", "Payment", "Rooms"],
    }),
  }),
});
export const {
  useBookingFeedInfiniteQuery,
  useBookingQuery,
  useCreateBookingMutation,
  useBookingActionMutation,
} = bookingsApi;

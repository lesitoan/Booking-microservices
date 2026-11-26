import { baseApi } from "@/store/api/base-api";
import type { components } from "@/types/api.generated";
import type { Meta } from "@/features/catalog/api/catalog-api";
export type Booking = components["schemas"]["booking_Booking"];
export type BookingDetail = components["schemas"]["booking_BookingDetail"];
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
    booking: build.query<BookingDetail, string>({
      query: (id) => "/bookings/" + id,
      transformResponse: (response: { data: BookingDetail }) => response.data,
      providesTags: ["Bookings"],
    }),
    requestBookingCancellation: build.mutation<
      { bookingId: string; cancellationId: string },
      {
        id: string;
        key: string;
        expectedRefundPercent: 80 | 100;
        reason?: string;
      }
    >({
      query: ({ id, key, ...body }) => ({
        url: "/bookings/" + id + "/cancellations",
        method: "POST",
        body,
        headers: { "Idempotency-Key": key },
      }),
      transformResponse: (response: {
        data: { bookingId: string; cancellationId: string };
      }) => response.data,
      invalidatesTags: ["Bookings"],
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
  useRequestBookingCancellationMutation,
  useCreateBookingMutation,
  useBookingActionMutation,
} = bookingsApi;

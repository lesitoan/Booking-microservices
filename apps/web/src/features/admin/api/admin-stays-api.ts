import { baseApi } from "@/store/api/base-api";
import type { operations } from "@/types/api.generated";
import type { Booking } from "@/features/bookings/api/bookings-api";
import type { AdminList } from "./admin-catalog-api";

export type StayView = NonNullable<
  operations["getApiV1AdminBookings"]["parameters"]["query"]
>["view"];
export type StayAction =
  | { operation: "CHECK_IN"; code: string }
  | { operation: "CHECK_OUT" }
  | { operation: "CANCEL"; refundPercent: 0 | 100; reason: string }
  | {
      operation: "APPROVE" | "REJECT";
      cancellationId: string;
      reason?: string;
    };

const adminStaysApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    adminStays: build.query<
      AdminList<Booking>,
      { view: StayView; page: number; pageSize: number }
    >({
      query: (params) => ({ url: "/admin/bookings", params }),
      providesTags: ["Bookings"],
    }),
    manageAdminStay: build.mutation<
      { bookingId: string; cancellationId?: string },
      { id: string; key: string; action: StayAction }
    >({
      query: ({ id, key, action }) => {
        const post = (suffix: string, body: object) => ({
          url: "/admin/bookings/" + id + "/" + suffix,
          method: "POST",
          body,
          headers: { "Idempotency-Key": key },
        });
        switch (action.operation) {
          case "CHECK_IN":
            return post("check-in", { code: action.code });
          case "CHECK_OUT":
            return post("check-out", {});
          case "CANCEL":
            return post("cancel", {
              refundPercent: action.refundPercent,
              reason: action.reason,
            });
          case "APPROVE":
          case "REJECT":
            return post(
              "cancellations/" + action.cancellationId + "/decision",
              { decision: action.operation, reason: action.reason },
            );
        }
      },
      transformResponse: (response: {
        data: { bookingId: string; cancellationId?: string };
      }) => response.data,
      invalidatesTags: ["Bookings", "Sagas", "Rooms", "Refunds"],
    }),
  }),
});

export const { useAdminStaysQuery, useManageAdminStayMutation } = adminStaysApi;

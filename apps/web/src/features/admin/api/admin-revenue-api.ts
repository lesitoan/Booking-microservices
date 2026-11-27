import { baseApi } from "@/store/api/base-api";
import type { components } from "@/types/api.generated";
import { responseData } from "./admin-catalog-api";

export type Revenue = components["schemas"]["booking_Revenue"];
export type RevenueQuery = Pick<Revenue, "fromDate" | "toDate" | "groupBy">;

export const { useAdminRevenueQuery } = baseApi.injectEndpoints({
  endpoints: (build) => ({
    adminRevenue: build.query<Revenue, RevenueQuery>({
      query: (params) => ({ url: "/admin/statistics/revenue", params }),
      transformResponse: responseData,
      providesTags: ["Bookings", "Refunds"],
    }),
  }),
});

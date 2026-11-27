import { baseApi } from "@/store/api/base-api";
import type { components } from "@/types/api.generated";
import type { Meta } from "@/features/catalog/api/catalog-api";
export type AvailabilityCalendar =
  components["schemas"]["inventory_AvailabilityCalendar"];
export type CalendarSearch = {
  roomId?: string;
  fromDate: string;
  toDate: string;
  page: number;
  pageSize: number;
};
export const availabilityApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    availabilityCalendar: build.query<
      { data: AvailabilityCalendar; meta: Meta },
      CalendarSearch
    >({
      query: (params) => ({ url: "/availability-calendar", params }),
      providesTags: ["Rooms"],
    }),
  }),
});
export const { useAvailabilityCalendarQuery } = availabilityApi;

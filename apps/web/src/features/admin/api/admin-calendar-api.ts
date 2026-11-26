import { baseApi } from "@/store/api/base-api";
import type { CalendarSearch } from "@/features/availability/api/availability-api";
import type { Meta } from "@/features/catalog/api/catalog-api";
import type { components, operations } from "@/types/api.generated";

type AdminAvailabilityCalendar =
  components["schemas"]["inventory_AdminAvailabilityCalendar"];
type CalendarStatus =
  operations["getApiV1AdminBookingsCalendarStatus"]["responses"][200]["content"]["application/json"]["data"][number];

export type CalendarStayStatus = CalendarStatus["status"];

const adminCalendarApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    adminAvailabilityCalendar: build.query<
      { data: AdminAvailabilityCalendar; meta: Meta },
      CalendarSearch
    >({
      query: (params) => ({ url: "/admin/availability-calendar", params }),
      providesTags: ["Rooms"],
    }),
    adminCalendarStatuses: build.query<CalendarStatus[], string>({
      query: (bookingIds) => ({
        url: "/admin/bookings/calendar-status",
        params: { bookingIds },
      }),
      transformResponse: (response: { data: CalendarStatus[] }) =>
        response.data,
      providesTags: ["Bookings"],
    }),
  }),
});

export const {
  useAdminAvailabilityCalendarQuery,
  useAdminCalendarStatusesQuery,
} = adminCalendarApi;

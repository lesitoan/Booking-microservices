import { createApi } from "@reduxjs/toolkit/query/react";
import { baseQuery } from "./base-query";
export const baseApi = createApi({
  reducerPath: "gatewayApi",
  baseQuery,
  tagTypes: [
    "Property",
    "Rooms",
    "Bookings",
    "Payment",
    "Sagas",
    "Reviews",
    "Refunds",
    "Users",
  ],
  refetchOnFocus: true,
  refetchOnReconnect: true,
  endpoints: () => ({}),
});

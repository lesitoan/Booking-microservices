import { baseApi } from "@/store/api/base-api";
import type { components } from "@/types/api.generated";
export type Payment = components["schemas"]["payment_Payment"];
export const paymentsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    payment: build.query<Payment, string>({
      query: (id) => "/payments/" + id,
      transformResponse: (response: { data: Payment }) => response.data,
      providesTags: ["Payment"],
    }),
    checkPayment: build.mutation<unknown, { id: string; key: string }>({
      query: ({ id, key }) => ({
        url: "/payments/" + id + "/check",
        method: "POST",
        body: {},
        headers: { "Idempotency-Key": key },
      }),
      invalidatesTags: ["Payment", "Bookings"],
    }),
  }),
});
export const { usePaymentQuery, useCheckPaymentMutation } = paymentsApi;

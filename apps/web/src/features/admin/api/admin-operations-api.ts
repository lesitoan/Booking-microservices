import { baseApi } from "@/store/api/base-api";
import type { components, operations } from "@/types/api.generated";
import { responseData, type AdminList } from "./admin-catalog-api";

export type Saga = components["schemas"]["booking_Saga"];
export type Review = components["schemas"]["payment_Review"];
export type Receipt = components["schemas"]["payment_Receipt"];
export type Refund = components["schemas"]["payment_Refund"];
type RefundDetail = components["schemas"]["payment_RefundDetail"];
export type ReconcileRequest =
  operations["postApiV1AdminPaymentsReconcile"]["requestBody"]["content"]["application/json"];
type ReconcileAccepted = components["schemas"]["payment_ReconcileAccepted"];
export type SagaFilter = NonNullable<
  operations["getApiV1AdminSagas"]["parameters"]["query"]
>["state"];
type Search<T = string> = { page: number; pageSize: number; state?: T };
type Reason = { reason: string; key: string };

function post(url: string, key: string, body: object) {
  return { url, method: "POST", body, headers: { "Idempotency-Key": key } };
}

const payments = "/admin/payments";
const sagas = "/admin/sagas";

const adminOperationsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    adminSagas: build.query<AdminList<Saga>, Search<SagaFilter>>({
      query: (params) => ({ url: sagas, params }),
      providesTags: ["Sagas"],
    }),
    adminSaga: build.query<Saga, string>({
      query: (id) => sagas + "/" + id,
      transformResponse: responseData,
      providesTags: ["Sagas"],
    }),
    recoverAdminSaga: build.mutation<
      { sagaId: string; state: string; commandIds: string[] },
      Reason & { id: string; expectedVersion: number }
    >({
      query: ({ id, key, ...body }) =>
        post(sagas + "/" + id + "/recover", key, body),
      transformResponse: responseData,
      invalidatesTags: (result) => (result ? ["Sagas"] : []),
    }),
    adminReviews: build.query<AdminList<Review>, Search>({
      query: (params) => ({ url: payments + "/reviews", params }),
      providesTags: ["Reviews"],
    }),
    adminReceipt: build.query<Receipt, string>({
      query: (id) => payments + "/receipts/" + id,
      transformResponse: responseData,
      providesTags: ["Reviews", "Refunds"],
    }),
    adminRefunds: build.query<AdminList<Refund>, Search>({
      query: (params) => ({ url: payments + "/refunds", params }),
      providesTags: ["Refunds"],
    }),
    adminRefund: build.query<RefundDetail, string>({
      query: (id) => payments + "/refunds/" + id,
      transformResponse: responseData,
      providesTags: ["Refunds"],
    }),
    reconcileAdminPayments: build.mutation<
      ReconcileAccepted,
      ReconcileRequest & { key: string }
    >({
      query: ({ key, ...body }) => post(payments + "/reconcile", key, body),
      transformResponse: responseData,
    }),
    refundAdminReceipt: build.mutation<
      { refundId: string; state: string },
      Reason & { id: string }
    >({
      query: ({ id, key, reason }) =>
        post(payments + "/receipts/" + id + "/refund", key, { reason }),
      transformResponse: responseData,
      invalidatesTags: (result) => (result ? ["Reviews", "Refunds"] : []),
    }),
    retryAdminRefund: build.mutation<
      { refundId: string; state: string },
      Reason & { id: string }
    >({
      query: ({ id, key, reason }) =>
        post(payments + "/refunds/" + id + "/retry", key, { reason }),
      transformResponse: responseData,
      invalidatesTags: (result) => (result ? ["Refunds"] : []),
    }),
  }),
});

export const {
  useAdminSagasQuery,
  useAdminSagaQuery,
  useRecoverAdminSagaMutation,
  useAdminReviewsQuery,
  useAdminReceiptQuery,
  useAdminRefundsQuery,
  useAdminRefundQuery,
  useReconcileAdminPaymentsMutation,
  useRefundAdminReceiptMutation,
  useRetryAdminRefundMutation,
} = adminOperationsApi;

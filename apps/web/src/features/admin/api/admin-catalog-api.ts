import { baseApi } from "@/store/api/base-api";
import type { Meta, Property, Room } from "@/features/catalog/api/catalog-api";
import type { components, operations } from "@/types/api.generated";

export type AdminList<T> = { data: T[]; meta: Meta };
export type VersionedRoom = Room & { active: boolean; version: number };
export type VersionedProperty = Property & { version: number };
export type DateRange = { fromDate: string; toDate: string };
export type Prices = components["schemas"]["inventory_Prices"];
export type RoomCalendar =
  operations["getApiV1AdminRoomsIdCalendar"]["responses"][200]["content"]["application/json"]["data"];
export type RoomValues =
  operations["postApiV1AdminRooms"]["requestBody"]["content"]["application/json"];
export type PropertyValues =
  operations["patchApiV1AdminProperty"]["requestBody"]["content"]["application/json"];

export function responseData<T>(response: { data: T }) {
  return response.data;
}

function versionHeader(version: number) {
  return { "If-Match": '"' + version + '"' };
}

const roomUrl = (id: string) => "/admin/rooms/" + id;

const adminCatalogApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    adminProperty: build.query<VersionedProperty, void>({
      query: () => "/admin/property",
      transformResponse: responseData,
      providesTags: ["Property"],
    }),
    editAdminProperty: build.mutation<
      VersionedProperty,
      { body: PropertyValues; version: number }
    >({
      query: ({ body, version }) => ({
        url: "/admin/property",
        method: "PATCH",
        body,
        headers: versionHeader(version),
      }),
      transformResponse: responseData,
      invalidatesTags: (result) => (result ? ["Property", "Rooms"] : []),
    }),
    adminRooms: build.query<
      AdminList<VersionedRoom>,
      { page: number; pageSize: number; includeArchived: boolean }
    >({
      query: (params) => ({ url: "/admin/rooms", params }),
      providesTags: ["Rooms"],
    }),
    createAdminRoom: build.mutation<
      VersionedRoom,
      { body: RoomValues; key: string }
    >({
      query: ({ body, key }) => ({
        url: "/admin/rooms",
        method: "POST",
        body,
        headers: { "Idempotency-Key": key },
      }),
      transformResponse: responseData,
      invalidatesTags: (result) => (result ? ["Rooms"] : []),
    }),
    editAdminRoom: build.mutation<
      VersionedRoom,
      { id: string; version: number; body: RoomValues }
    >({
      query: ({ id, version, body }) => ({
        url: roomUrl(id),
        method: "PATCH",
        body,
        headers: versionHeader(version),
      }),
      transformResponse: responseData,
      invalidatesTags: (result) => (result ? ["Rooms"] : []),
    }),
    setAdminRoomActive: build.mutation<
      VersionedRoom,
      { id: string; version: number; active: boolean; key: string }
    >({
      query: ({ id, version, active, key }) => ({
        url: roomUrl(id) + (active ? "/restore" : "/archive"),
        method: "POST",
        body: {},
        headers: { ...versionHeader(version), "Idempotency-Key": key },
      }),
      transformResponse: responseData,
      invalidatesTags: (result) => (result ? ["Rooms"] : []),
    }),
    adminPrices: build.query<Prices, DateRange & { id: string }>({
      query: ({ id, ...params }) => ({ url: roomUrl(id) + "/prices", params }),
      transformResponse: responseData,
      providesTags: ["Rooms"],
    }),
    updateAdminPrices: build.mutation<
      Prices,
      DateRange & { id: string; version: number; amount?: string }
    >({
      query: ({ id, version, amount, ...range }) => ({
        url: roomUrl(id) + "/prices",
        headers: versionHeader(version),
        ...(amount === undefined
          ? { method: "DELETE", params: range }
          : { method: "PUT", body: { ...range, amount } }),
      }),
      transformResponse: responseData,
      invalidatesTags: (result) => (result ? ["Rooms"] : []),
    }),
    adminRoomCalendar: build.query<RoomCalendar, DateRange & { id: string }>({
      query: ({ id, ...params }) => ({
        url: roomUrl(id) + "/calendar",
        params,
      }),
      transformResponse: responseData,
      providesTags: ["Rooms"],
    }),
  }),
});

export const {
  useAdminPropertyQuery,
  useEditAdminPropertyMutation,
  useAdminRoomsQuery,
  useCreateAdminRoomMutation,
  useEditAdminRoomMutation,
  useSetAdminRoomActiveMutation,
  useAdminPricesQuery,
  useUpdateAdminPricesMutation,
  useAdminRoomCalendarQuery,
} = adminCatalogApi;

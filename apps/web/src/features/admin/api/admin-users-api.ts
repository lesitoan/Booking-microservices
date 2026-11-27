import { baseApi } from "@/store/api/base-api";
import type { components } from "@/types/api.generated";
import type { AdminList } from "./admin-catalog-api";

export type AdminUser = components["schemas"]["identity_AdminUser"];
export type AccountState = AdminUser["accountState"];
type UserFields = Pick<AdminUser, "email" | "displayName">;

export type CustomerAction =
  | { kind: "create"; fields: UserFields & { password: string } }
  | { kind: "edit"; id: string; fields: UserFields }
  | { kind: "lock" | "unlock"; id: string; reason: string };

const adminUsersApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    adminUsers: build.query<
      AdminList<AdminUser>,
      { page: number; pageSize: number; q?: string; state?: AccountState }
    >({
      query: (params) => ({ url: "/admin/users", params }),
      providesTags: ["Users"],
    }),
    manageCustomer: build.mutation<{ data: AdminUser }, CustomerAction>({
      query: (action) => {
        if (action.kind === "create") {
          return { url: "/admin/users", method: "POST", body: action.fields };
        }
        const url = "/admin/users/" + action.id;
        if (action.kind === "edit") {
          return { url, method: "PATCH", body: action.fields };
        }
        return {
          url: url + "/" + action.kind,
          method: "POST",
          body: { reason: action.reason },
        };
      },
      invalidatesTags: (_result, _error, action) =>
        action.kind === "lock" || action.kind === "unlock" || !_error
          ? ["Users"]
          : [],
    }),
  }),
});

export const { useAdminUsersQuery, useManageCustomerMutation } = adminUsersApi;

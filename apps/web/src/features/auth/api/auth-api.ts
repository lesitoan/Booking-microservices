import { baseApi } from "@/store/api/base-api";
import type { Session, User } from "../model/auth-slice";
export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    login: build.mutation<
      { data: Session },
      { email: string; password: string }
    >({ query: (body) => ({ url: "/auth/login", method: "POST", body }) }),
    register: build.mutation<
      { data: User },
      { email: string; password: string; displayName: string }
    >({ query: (body) => ({ url: "/auth/register", method: "POST", body }) }),
    profile: build.query<{ data: User }, void>({
      query: () => "/auth/me",
    }),
    changePassword: build.mutation<
      { data: { changed: boolean } },
      { currentPassword: string; newPassword: string }
    >({
      query: (body) => ({ url: "/auth/password", method: "POST", body }),
    }),
    logout: build.mutation<{ data: { loggedOut: boolean } }, void>({
      query: () => ({ url: "/auth/logout", method: "POST", body: {} }),
    }),
  }),
});
export const {
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useProfileQuery,
  useChangePasswordMutation,
} = authApi;

import {
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import { Mutex } from "async-mutex";
import type { AuthState, Session } from "@/features/auth/model/auth-slice";
import {
  sessionCleared,
  sessionReceived,
} from "@/features/auth/model/auth-slice";
const refreshMutex = new Mutex();
export const apiOrigin = process.env.NEXT_PUBLIC_API_ORIGIN || "";
const raw = fetchBaseQuery({
  baseUrl: apiOrigin + "/api/v1",
  credentials: "include",
  timeout: 12000,
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as { auth: AuthState }).auth.accessToken;
    if (token) headers.set("authorization", "Bearer " + token);
    headers.set("accept", "application/json");
    return headers;
  },
});
export const baseQuery: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, options) => {
  await refreshMutex.waitForUnlock();
  const previousToken = (api.getState() as { auth: AuthState }).auth
    .accessToken;
  let result = await raw(args, api, options);
  const url = typeof args === "string" ? args : args.url;
  if (
    result.error?.status !== 401 ||
    (url.startsWith("/auth/") && url !== "/auth/me")
  )
    return result;
  const release = await refreshMutex.acquire();
  try {
    const currentToken = (api.getState() as { auth: AuthState }).auth
      .accessToken;
    if (currentToken && currentToken !== previousToken)
      return await raw(args, api, options);
    const refreshed = await raw(
      { url: "/auth/refresh", method: "POST", body: {} },
      api,
      options,
    );
    const session = (refreshed.data as { data?: Session } | undefined)?.data;
    if (session) {
      api.dispatch(sessionReceived(session));
      result = await raw(args, api, options);
    } else if (
      refreshed.error?.status === 401 ||
      refreshed.error?.status === 403
    )
      api.dispatch(sessionCleared());
    // A network failure must not silently become a successful logout or replay a mutation.
    return result;
  } finally {
    release();
  }
};

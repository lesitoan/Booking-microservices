import { createAsyncThunk } from "@reduxjs/toolkit";
import type { RootState } from "@/store";
import { apiOrigin } from "@/store/api/base-query";
import {
  restoring,
  sessionCleared,
  sessionReceived,
  sessionUnavailable,
  type Session,
} from "./auth-slice";
export const restoreSession = createAsyncThunk<
  void,
  void,
  { state: RootState }
>(
  "auth/restore",
  async (_, { dispatch }) => {
    dispatch(restoring());
    try {
      const response = await fetch(apiOrigin + "/api/v1/auth/refresh", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 401) {
        dispatch(sessionCleared());
        return;
      }
      if (!response.ok) {
        dispatch(sessionUnavailable());
        return;
      }
      const { data } = (await response.json()) as { data: Session };
      dispatch(sessionReceived(data));
    } catch {
      dispatch(sessionUnavailable());
    }
  },
  {
    condition: (_, { getState }) =>
      !["restoring", "authenticated", "guest"].includes(getState().auth.status),
  },
);

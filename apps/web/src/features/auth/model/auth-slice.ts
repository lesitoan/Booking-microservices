import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
export type User = {
  id: string;
  email: string;
  displayName: string;
  role: "CUSTOMER" | "ADMIN";
};
export type Session = { accessToken: string; expiresIn: number; user: User };
export type AuthState = {
  status: "idle" | "restoring" | "authenticated" | "guest" | "unavailable";
  accessToken: string | null;
  user: User | null;
};
const initialState: AuthState = {
  status: "idle",
  accessToken: null,
  user: null,
};
export const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    restoring: (state) => {
      state.status = "restoring";
    },
    sessionReceived: (state, action: PayloadAction<Session>) => {
      state.status = "authenticated";
      state.accessToken = action.payload.accessToken;
      state.user = action.payload.user;
    },
    sessionCleared: (state) => {
      state.status = "guest";
      state.accessToken = null;
      state.user = null;
    },
    sessionUnavailable: (state) => {
      state.status = "unavailable";
      state.accessToken = null;
      state.user = null;
    },
  },
});
export const {
  restoring,
  sessionReceived,
  sessionCleared,
  sessionUnavailable,
} = authSlice.actions;

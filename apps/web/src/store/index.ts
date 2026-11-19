import {
  configureStore,
  createListenerMiddleware,
  isAnyOf,
} from "@reduxjs/toolkit";
import {
  authSlice,
  sessionCleared,
  sessionReceived,
} from "@/features/auth/model/auth-slice";
import { baseApi } from "./api/base-api";
export const makeStore = () => {
  const listener = createListenerMiddleware();
  listener.startListening({
    matcher: isAnyOf(sessionCleared, sessionReceived),
    effect: (action, api) => {
      const previous = api.getOriginalState() as {
        auth: { user: { id: string } | null };
      };
      if (
        sessionCleared.match(action) ||
        (sessionReceived.match(action) &&
          previous.auth.user?.id !== action.payload.user.id)
      )
        api.dispatch(baseApi.util.resetApiState());
    },
  });
  return configureStore({
    reducer: {
      auth: authSlice.reducer,
      [baseApi.reducerPath]: baseApi.reducer,
    },
    middleware: (getDefault) =>
      getDefault().prepend(listener.middleware).concat(baseApi.middleware),
    devTools: process.env.NODE_ENV !== "production",
  });
};
export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];

import React, { type ReactElement } from "react";
import { render, type RenderOptions } from "@testing-library/react";
import { Provider } from "react-redux";
import { makeStore, type AppStore } from "@/store";
import {
  restoring,
  sessionCleared,
  sessionReceived,
  sessionUnavailable,
  type Session,
} from "@/features/auth/model/auth-slice";

export type AuthPreset =
  | { kind: "idle" }
  | { kind: "restoring" }
  | { kind: "guest" }
  | { kind: "unavailable" }
  | { kind: "authenticated"; session: Session };

export function createTestStore(preset: AuthPreset = { kind: "guest" }): AppStore {
  const store = makeStore();
  if (preset.kind === "restoring") store.dispatch(restoring());
  else if (preset.kind === "guest") store.dispatch(sessionCleared());
  else if (preset.kind === "unavailable") store.dispatch(sessionUnavailable());
  else if (preset.kind === "authenticated") store.dispatch(sessionReceived(preset.session));
  return store;
}

export function renderWithStore(
  ui: ReactElement,
  options: { auth?: AuthPreset } & Omit<RenderOptions, "wrapper"> = {},
) {
  const { auth = { kind: "guest" }, ...renderOptions } = options;
  const store = createTestStore(auth);
  function Wrapper({ children }: { children: React.ReactNode }) {
    return <Provider store={store}>{children}</Provider>;
  }
  return {
    store,
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
  };
}

"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Provider } from "react-redux";
import { setupListeners } from "@reduxjs/toolkit/query";
import { makeStore } from ".";
import { restoreSession } from "@/features/auth/model/restore-session";
export function StoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(makeStore);
  useEffect(() => {
    const stop = setupListeners(store.dispatch);
    void store.dispatch(restoreSession());
    return stop;
  }, [store]);
  return <Provider store={store}>{children}</Provider>;
}

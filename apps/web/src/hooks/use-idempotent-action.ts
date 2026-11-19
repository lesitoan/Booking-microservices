"use client";
import { useRef } from "react";
import { useAppSelector } from "@/store/hooks";
export function useIdempotentAction(scope: string) {
  const actor = useAppSelector((state) => state.auth.user?.id);
  const memory = useRef<{ fingerprint: string; key: string } | null>(null);
  return async <T>(
    payload: unknown,
    perform: (key: string) => Promise<T>,
  ): Promise<T> => {
    const input = new TextEncoder().encode(
      JSON.stringify({ actor, scope, payload }),
    );
    const fingerprint = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", input)),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
    const storageKey = "booking.intent:" + (actor || "guest") + ":" + scope;
    let previous = memory.current;
    try {
      previous =
        JSON.parse(sessionStorage.getItem(storageKey) || "null") || previous;
    } catch {
      /* Restricted storage: keep in memory. */
    }
    const record =
      previous?.fingerprint === fingerprint
        ? previous
        : { fingerprint, key: crypto.randomUUID() };
    memory.current = record;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(record));
    } catch {
      /* Memory fallback. */
    }
    const result = await perform(record.key);
    memory.current = null;
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      /* Memory fallback. */
    }
    return result;
  };
}

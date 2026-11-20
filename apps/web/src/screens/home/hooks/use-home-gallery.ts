"use client";
import { useReducer, useEffect } from "react";
import { HOMESTAY } from "@/lib/constants/homestay";
type Action =
  { type: "open"; index: number } | { type: "close" | "next" | "previous" };
function reducer(state: number | null, action: Action) {
  if (action.type === "open") return action.index;
  if (action.type === "close") return null;
  if (state === null) return null;
  return (
    (state + (action.type === "next" ? 1 : -1) + HOMESTAY.images.length) %
    HOMESTAY.images.length
  );
}
export function useHomeGallery() {
  const [index, dispatch] = useReducer(reducer, null);
  useEffect(() => {
    if (index === null) return;
    const handle = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        dispatch({ type: "next" });
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        dispatch({ type: "previous" });
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [index]);
  return {
    index,
    image: index === null ? null : HOMESTAY.images[index],
    open: (index: number) => dispatch({ type: "open", index }),
    close: () => dispatch({ type: "close" }),
    next: () => dispatch({ type: "next" }),
    previous: () => dispatch({ type: "previous" }),
  };
}

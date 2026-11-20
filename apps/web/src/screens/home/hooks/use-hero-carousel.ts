"use client";
import { useEffect, useReducer } from "react";
import { HOMESTAY } from "@/lib/constants/homestay";
type State = { index: number; playing: boolean };
type Action = { type: "next" | "previous" | "toggle" };
function reducer(state: State, action: Action): State {
  if (action.type === "toggle") return { ...state, playing: !state.playing };
  return {
    ...state,
    index:
      (state.index +
        (action.type === "next" ? 1 : -1) +
        HOMESTAY.images.length) %
      HOMESTAY.images.length,
  };
}
export function useHeroCarousel() {
  const [state, dispatch] = useReducer(reducer, { index: 0, playing: false });
  useEffect(() => {
    if (
      !state.playing ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const timer = setInterval(() => {
      if (!document.hidden) dispatch({ type: "next" });
    }, 6000);
    return () => clearInterval(timer);
  }, [state.playing]);
  return {
    ...state,
    image: HOMESTAY.images[state.index],
    next: () => dispatch({ type: "next" }),
    previous: () => dispatch({ type: "previous" }),
    toggle: () => dispatch({ type: "toggle" }),
  };
}

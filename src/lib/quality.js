"use client";

import { useSyncExternalStore } from "react";

/* Render-quality level, lowered automatically when the device can't keep up.
   0 = full look, 1 = lighter (no film grain, no MSAA, 1x pixel density),
   2 = lightest (also no bloom, no planar reflection, fewer smoke sheets). */
let level = 0;
const subs = new Set();

export const getQuality = () => level;

export function setQuality(next) {
  if (next === level) return;
  level = next;
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("fx-lite", level >= 1);
    document.documentElement.classList.toggle("fx-low", level >= 2);
  }
  subs.forEach((fn) => fn());
}

export function useQuality() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    getQuality,
    () => 0
  );
}

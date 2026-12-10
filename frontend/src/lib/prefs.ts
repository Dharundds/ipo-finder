import { useSyncExternalStore } from "react";

// The user's GMP target: only show IPOs whose aggregated GMP implies at least
// this % gain over the issue price. null = no target. Saved in this browser.
const KEY = "ipo-finder:gmp-target";
const listeners = new Set<() => void>();

function read(): number | null {
  const v = Number(localStorage.getItem(KEY));
  return localStorage.getItem(KEY) !== null && Number.isFinite(v) ? v : null;
}

let snapshot = read();

export function setGmpTarget(v: number | null) {
  snapshot = v;
  if (v === null) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, String(v));
  listeners.forEach((l) => l());
}

window.addEventListener("storage", (e) => {
  if (e.key === KEY) {
    snapshot = read();
    listeners.forEach((l) => l());
  }
});

export function useGmpTarget() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
  );
}

export const GMP_TARGETS = [5, 10, 15, 20, 30, 50];

// Whether an IPO's aggregated GMP meets the target. IPOs without a GMP never do.
export function meetsTarget(estPct: number | undefined, target: number | null) {
  if (target === null) return true;
  return estPct !== undefined && estPct >= target;
}

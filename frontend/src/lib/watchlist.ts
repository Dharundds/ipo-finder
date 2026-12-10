import { useSyncExternalStore } from "react";

const KEY = "ipo-finder:watchlist";
const listeners = new Set<() => void>();

function read(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

let snapshot = read();

function write(ids: string[]) {
  snapshot = ids;
  localStorage.setItem(KEY, JSON.stringify(ids));
  listeners.forEach((l) => l());
}

window.addEventListener("storage", (e) => {
  if (e.key === KEY) {
    snapshot = read();
    listeners.forEach((l) => l());
  }
});

export function toggleWatch(id: string) {
  write(snapshot.includes(id) ? snapshot.filter((x) => x !== id) : [...snapshot, id]);
}

export function useWatchlist() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
  );
}

// Drop starred ids that no longer exist in the data (e.g. demo IPOs starred
// before live data was available).
export function pruneWatch(known: Set<string>) {
  const kept = snapshot.filter((id) => known.has(id));
  if (kept.length !== snapshot.length) write(kept);
}

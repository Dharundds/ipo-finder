import { useSyncExternalStore } from "react";

// "My applications": what the user says they applied for and the result.
// Stored only in this browser. We never ask for PAN or application numbers.
export type Outcome = "applied" | "allotted" | "not_allotted";

export interface Application {
  outcome: Outcome;
  lots: number;
  updatedAt: string;
}

type Apps = Record<string, Application>;

const KEY = "ipo-finder:applications";
const listeners = new Set<() => void>();

function read(): Apps {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
}

let snapshot = read();

function write(next: Apps) {
  snapshot = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

window.addEventListener("storage", (e) => {
  if (e.key === KEY) {
    snapshot = read();
    listeners.forEach((l) => l());
  }
});

export function setApplication(id: string, app: Omit<Application, "updatedAt"> | null) {
  const next = { ...snapshot };
  if (app) next[id] = { ...app, updatedAt: new Date().toISOString() };
  else delete next[id];
  write(next);
}

export function useApplications() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
  );
}

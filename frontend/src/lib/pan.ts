import { useSyncExternalStore } from "react";

// The user's PAN, kept only in this browser so they can paste it on registrar
// sites. Never put it in a URL, a log or a request.
const KEY = "ipo-finder:pan";
const listeners = new Set<() => void>();

// The 4th letter is the holder type (P = person, H = HUF, C = company...).
const PAN_RE = /^[A-Z]{3}[ABCEFGHJLPT][A-Z][0-9]{4}[A-Z]$/;
export const cleanPan = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
export const isPan = (s: string) => PAN_RE.test(s);
export const maskPan = (s: string) => "••••••" + s.slice(-4);

function read(): string {
  try {
    const v = cleanPan(localStorage.getItem(KEY) ?? "");
    return isPan(v) ? v : "";
  } catch {
    return ""; // storage blocked
  }
}

let snapshot = read();

const emit = () => listeners.forEach((l) => l());

window.addEventListener("storage", (e) => {
  if (e.key === KEY || e.key === null) {
    snapshot = read();
    emit();
  }
});

// remember = false keeps it only until the page is closed or reloaded.
export function setPan(pan: string, remember: boolean) {
  snapshot = pan;
  try {
    if (remember) localStorage.setItem(KEY, pan);
    else localStorage.removeItem(KEY);
  } catch {
    // storage blocked: it still works for this visit
  }
  emit();
}

export const clearPan = () => setPan("", false);

export function usePan() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
  );
}

// Sites we know. A PAN is only copied on the way to one of these, never for a
// link that merely came from a page we scraped. Keep in step with
// backend/ipo/allotment.go.
const TRUSTED = new Set([
  "in.mpms.mufg.com",
  "ipostatus.kfintech.com",
  "ipo.bigshareonline.com",
  "www.skylinerta.com",
  "ipo.cameoindia.com",
  "www.purvashare.com",
  "maashitla.com",
  "www.masserv.com",
  "www.bseindia.com",
  "www.nseindia.com",
]);

export function isTrustedSite(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && TRUSTED.has(u.hostname);
  } catch {
    return false;
  }
}

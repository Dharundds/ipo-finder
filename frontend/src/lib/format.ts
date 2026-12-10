const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const inr0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const rupees = (n: number, digits0 = false) => `₹${(digits0 ? inr0 : inr).format(n)}`;
export const num = (n: number) => inr.format(n);
export const crore = (n: number) => `₹${inr.format(n)} Cr`;
export const times = (n: number) => `${n.toFixed(2)}x`;
export const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;

export function priceBand(low: number, high: number) {
  if (!high) return "To be announced";
  return low && low !== high ? `₹${inr.format(low)} – ₹${inr.format(high)}` : rupees(high);
}

function parse(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day);
}

export function date(d: string | null, withYear = false) {
  if (!d) return "TBA";
  return parse(d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    weekday: withYear ? undefined : "short",
  });
}

export function istToday() {
  const now = new Date(Date.now() + (330 + new Date().getTimezoneOffset()) * 60000);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Whole days from today (IST) to d; negative if past. */
export function daysFromToday(d: string | null) {
  if (!d) return null;
  return Math.round((parse(d).getTime() - istToday().getTime()) / 86400000);
}

export function relative(d: string | null) {
  const n = daysFromToday(d);
  if (n === null) return "";
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

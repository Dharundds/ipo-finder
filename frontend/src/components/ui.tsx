import { useEffect, useState, type ReactNode } from "react";
import type { IPO, Status } from "../lib/api";
import { toggleWatch, useWatchlist } from "../lib/watchlist";
import { rupees } from "../lib/format";

const statusStyle: Record<Status, string> = {
  open: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  upcoming: "bg-sky-50 text-sky-700 ring-sky-600/20",
  closed: "bg-amber-50 text-amber-800 ring-amber-600/20",
  listed: "bg-slate-100 text-slate-700 ring-slate-500/20",
};
const statusLabel: Record<Status, string> = {
  open: "Open now",
  upcoming: "Upcoming",
  closed: "Allotment pending",
  listed: "Listed",
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${statusStyle[status]}`}>
      {status === "open" && <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />}
      {statusLabel[status]}
    </span>
  );
}

export function TypeBadge({ type }: { type: IPO["type"] }) {
  return (
    <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${type === "sme" ? "bg-violet-50 text-violet-700" : "bg-slate-100 text-slate-600"}`}>
      {type === "sme" ? "SME" : "Mainboard"}
    </span>
  );
}

export function WatchButton({ id, compact }: { id: string; compact?: boolean }) {
  const list = useWatchlist();
  const on = list.includes(id);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleWatch(id);
      }}
      aria-pressed={on}
      title={on ? "Remove from watchlist" : "Add to watchlist"}
      className={`inline-flex items-center gap-1.5 rounded-lg border text-sm font-medium transition ${compact ? "p-2" : "px-3 py-2"} ${
        on ? "border-amber-300 bg-amber-50 text-amber-700" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
      }`}
    >
      <svg viewBox="0 0 24 24" className="size-4" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2}>
        <path strokeLinejoin="round" d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
      </svg>
      {!compact && (on ? "Watching" : "Watch")}
    </button>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="tabular mt-0.5 text-sm font-semibold text-slate-900">{value}</div>
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}>{children}</section>;
}

export function DemoBanner({ demo, fetchedAt }: { demo: boolean; fetchedAt?: string }) {
  if (!demo) {
    const at = fetchedAt ? new Date(fetchedAt) : null;
    const time = at?.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    const isToday = at?.toDateString() === new Date().toDateString();
    const t = at ? (isToday ? time : `${at.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${time}`) : "";
    const stale = at !== null && Date.now() - at.getTime() > 24 * 3600_000;
    if (stale)
      return (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <strong>Old data.</strong> Last refreshed {t}. GMP and subscription have probably changed since then.
        </div>
      );
    return (
      <p className="flex items-center gap-2 text-xs text-slate-500">
        <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
        Aggregated from InvestorGain and IPOWatch{t && `, refreshed ${t}`}. We collect these numbers, we don't produce them: verify against the RHP.
      </p>
    );
  }
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
      <strong>Demo data.</strong> Companies, prices, subscription figures and GMP shown here are fictional, because the live sources couldn't be reached.
    </div>
  );
}

// Brokers are only linked to; we don't take applications ourselves.
const brokers = [
  { name: "Zerodha (Kite)", url: "https://kite.zerodha.com/" },
  { name: "Groww", url: "https://groww.in/ipo" },
  { name: "Upstox", url: "https://upstox.com/" },
  { name: "Angel One", url: "https://www.angelone.in/" },
  { name: "Dhan", url: "https://dhan.co/" },
  { name: "ICICI Direct", url: "https://www.icicidirect.com/" },
];

export function ApplyButton({ ipo, size = "md" }: { ipo: IPO; size?: "sm" | "md" }) {
  const [open, setOpen] = useState(false);
  const can = ipo.status === "open";
  const cls = size === "sm" ? "px-3 py-1.5 text-sm" : "px-4 py-2.5 text-sm";
  return (
    <>
      <button
        type="button"
        disabled={!can}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className={`rounded-lg font-semibold shadow-sm transition ${cls} ${
          can ? "bg-emerald-600 text-white hover:bg-emerald-700" : "cursor-not-allowed bg-slate-100 text-slate-400"
        }`}
        title={can ? "Apply through your broker" : "Applications are accepted only while the issue is open"}
      >
        {can ? "Apply" : ipo.status === "upcoming" ? "Opens soon" : "Closed"}
      </button>
      {open && <ApplyDialog ipo={ipo} onClose={() => setOpen(false)} />}
    </>
  );
}

function ApplyDialog({ ipo, onClose }: { ipo: IPO; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Apply for ${ipo.name}`} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Apply for {ipo.name}</h2>
            <p className="mt-1 text-sm text-slate-500">
              Bid at {rupees(ipo.priceHigh)} (cut-off) · {ipo.minLots > 1 ? `${ipo.minLots} lots` : "1 lot"} = {rupees(ipo.minInvestment, true)} minimum
            </p>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
            ✕
          </button>
        </div>
        <p className="mt-4 text-sm text-slate-600">Pick your broker. You'll finish the application there and approve the UPI mandate in your UPI app.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {brokers.map((b) => (
            <a
              key={b.name}
              href={b.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium hover:border-emerald-400 hover:bg-emerald-50"
            >
              {b.name}
              <span aria-hidden className="text-slate-400">↗</span>
            </a>
          ))}
        </div>
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
          You can also apply via ASBA in your bank's net banking. IPO Finder doesn't place bids or handle money.
        </p>
      </div>
    </div>
  );
}

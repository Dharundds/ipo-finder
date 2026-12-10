import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { listIPOs, type ListResponse, type Status } from "../lib/api";
import { IpoCard } from "../components/IpoCard";
import { DemoBanner } from "../components/ui";
import { Reminders } from "../components/Reminders";
import { GMP_TARGETS, meetsTarget, setGmpTarget, useGmpTarget } from "../lib/prefs";

const tabs: { key: Status | "all"; label: string }[] = [
  { key: "open", label: "Open now" },
  { key: "upcoming", label: "Upcoming" },
  { key: "closed", label: "Allotment pending" },
  { key: "listed", label: "Listed" },
  { key: "all", label: "All" },
];

export default function Home() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "open";
  const type = params.get("type") ?? "all";
  const q = params.get("q") ?? "";
  const [search, setSearch] = useState(q);
  const [data, setData] = useState<ListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const target = useGmpTarget();

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    const isDefault = k === "status" ? v === "open" : !v || v === "all";
    if (isDefault) next.delete(k);
    else next.set(k, v);
    setParams(next, { replace: true });
  };

  // Debounce the search box into the URL.
  useEffect(() => {
    const t = setTimeout(() => search !== q && set("q", search.trim()), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    listIPOs({ status, type, q })
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [status, type, q]);

  const counts = data?.counts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  // The GMP target only makes sense before listing; listed IPOs have a real price.
  const applyTarget = target !== null && status !== "listed";
  const items = (data?.items ?? []).filter((p) => !applyTarget || p.status === "listed" || meetsTarget(p.estListingGainPct, target));
  const hidden = (data?.items.length ?? 0) - items.length;
  const unlisted = (data?.items ?? []).filter((p) => p.status !== "listed");
  const unlistedShown = unlisted.length - hidden;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Indian IPOs, at a glance</h1>
        <p className="mt-1 text-slate-600">
          Mainboard and SME issues on NSE & BSE: dates, price bands, subscription and listing performance. IPO Finder is an aggregator: we
          collect GMP and IPO data from public sites and show where each number came from.
        </p>
      </div>

      <Reminders />

      {data && <DemoBanner demo={data.demo} fetchedAt={data.fetchedAt} />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tabs.slice(0, 4).map((t) => (
          <button
            key={t.key}
            onClick={() => set("status", t.key)}
            className={`rounded-2xl border p-4 text-left transition ${
              status === t.key ? "border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500" : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="text-xs font-medium text-slate-500">{t.label}</div>
            <div className="tabular mt-1 text-2xl font-bold">{counts[t.key as Status] ?? 0}</div>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={status === t.key}
              onClick={() => set("status", t.key)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${
                status === t.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
              {t.key === "all" ? ` (${total})` : ""}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <select
            value={target ?? ""}
            onChange={(e) => setGmpTarget(e.target.value === "" ? null : Number(e.target.value))}
            className={`rounded-lg border px-3 py-2 text-sm ${target !== null ? "border-emerald-500 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white"}`}
            aria-label="GMP target"
            title="Only show IPOs whose aggregated GMP is at least this much over the issue price. Saved in this browser."
          >
            <option value="">Any GMP</option>
            {GMP_TARGETS.map((t) => (
              <option key={t} value={t}>
                GMP ≥ {t}%
              </option>
            ))}
          </select>
          <select
            value={type}
            onChange={(e) => set("type", e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            aria-label="Issue type"
          >
            <option value="all">All issues</option>
            <option value="mainboard">Mainboard</option>
            <option value="sme">SME</option>
          </select>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company or sector"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm sm:w-64"
          />
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Couldn't load IPOs: {error}.{import.meta.env.DEV && " Is the Go API running on port 8080?"}
        </div>
      ) : loading && !data ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-slate-200/60" />
          ))}
        </div>
      ) : (
        <>
          {applyTarget && data && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm text-slate-700">
              <span>
                Your GMP target: <strong>≥ {target}%</strong> over the issue price. {unlistedShown} of {unlisted.length} {unlisted.length === 1 ? "IPO meets" : "IPOs meet"} it
                {hidden > 0 && `; ${hidden} below target or with no GMP yet ${hidden === 1 ? "is" : "are"} hidden`}
                {status === "all" && " (listed IPOs are always shown)"}.
              </span>
              <button onClick={() => setGmpTarget(null)} className="font-medium text-emerald-700 hover:underline">
                Clear target
              </button>
            </div>
          )}
          {data && items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
              {applyTarget && data.items.length > 0 ? `None of these IPOs has a GMP of ${target}% or more right now.` : "No IPOs match these filters."}
            </div>
          ) : (
            <div className={`space-y-3 transition-opacity ${loading ? "opacity-60" : ""}`}>
              {items.map((ipo) => (
                <IpoCard key={ipo.id} ipo={ipo} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

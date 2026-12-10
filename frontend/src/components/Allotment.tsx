import { useState } from "react";
import type { IPO } from "../lib/api";
import { setApplication, useApplications, type Outcome } from "../lib/applications";
import { date, daysFromToday, relative } from "../lib/format";
import { Card } from "./ui";
import { CheckLink } from "./Pan";

export function isAllotmentOut(ipo: IPO) {
  const n = daysFromToday(ipo.allotmentDate);
  return ipo.allotmentOut || ipo.status === "listed" || (n !== null && n < 0);
}

export function AllotmentCard({ ipo }: { ipo: IPO }) {
  const links = ipo.allotmentLinks ?? [];
  const out = isAllotmentOut(ipo);
  return (
    <Card>
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold">Allotment</h2>
        {out ? (
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">✓ Allotment out</span>
        ) : (
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            {ipo.allotmentDate ? `Expected ${date(ipo.allotmentDate)}` : "Date TBA"}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {out
          ? "Check your status on the registrar's site or the exchange. We'll copy your PAN so you can paste it there, then fill in the CAPTCHA."
          : `Basis of allotment is expected ${relative(ipo.allotmentDate) || "after bidding closes"}. The links below work once it's out.`}
      </p>
      {ipo.registrar && (
        <p className="mt-2 text-xs text-slate-500">
          Registrar: <span className="font-medium text-slate-700">{ipo.registrar}</span>
        </p>
      )}
      <div className="mt-3 flex flex-col gap-2">
        {links.map((l, i) => (
          <CheckLink
            key={l.url}
            link={l}
            className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm font-medium ${
              i === 0 && out ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100" : "border-slate-200 hover:bg-slate-50"
            }`}
          >
            {l.name}
            <span aria-hidden className="text-slate-400">↗</span>
          </CheckLink>
        ))}
      </div>
      {!ipo.detailLoaded && !ipo.registrar && <p className="mt-2 text-xs text-slate-500">Registrar not known yet, so the exchange pages are shown.</p>}
      <MyApplication ipo={ipo} />
    </Card>
  );
}

const outcomes: { key: Outcome; label: string }[] = [
  { key: "applied", label: "Applied" },
  { key: "allotted", label: "Allotted" },
  { key: "not_allotted", label: "Not allotted" },
];

export function MyApplication({ ipo }: { ipo: IPO }) {
  const apps = useApplications();
  const app = apps[ipo.id];
  const [lots, setLots] = useState(app?.lots ?? ipo.minLots);
  const canApply = ipo.status !== "upcoming";
  if (!canApply) return null;
  return (
    <div className="mt-4 border-t border-slate-100 pt-4">
      <div className="text-sm font-medium">My application</div>
      <p className="text-xs text-slate-500">Saved only in this browser.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {outcomes.map((o) => (
          <button
            key={o.key}
            onClick={() => setApplication(ipo.id, app?.outcome === o.key ? null : { outcome: o.key, lots })}
            aria-pressed={app?.outcome === o.key}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
              app?.outcome === o.key
                ? o.key === "not_allotted"
                  ? "border-slate-400 bg-slate-100 text-slate-800"
                  : "border-emerald-400 bg-emerald-50 text-emerald-800"
                : "border-slate-200 text-slate-600 hover:border-slate-300"
            }`}
          >
            {o.label}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-600">
          Lots
          <input
            type="number"
            min={ipo.minLots}
            value={lots}
            onChange={(e) => {
              const v = Math.max(ipo.minLots, Number(e.target.value) || ipo.minLots);
              setLots(v);
              if (app) setApplication(ipo.id, { outcome: app.outcome, lots: v });
            }}
            className="w-14 rounded-md border border-slate-200 px-2 py-1 text-xs"
          />
        </label>
      </div>
    </div>
  );
}

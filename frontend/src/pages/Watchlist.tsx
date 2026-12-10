import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listIPOs, type IPO } from "../lib/api";
import { useWatchlist } from "../lib/watchlist";
import { setApplication, useApplications } from "../lib/applications";
import { IpoCard } from "../components/IpoCard";
import { Reminders } from "../components/Reminders";
import { Card } from "../components/ui";
import { date, pct, rupees } from "../lib/format";

const outcomeLabel = { applied: "Applied, awaiting allotment", allotted: "Allotted", not_allotted: "Not allotted" };

export default function Watchlist() {
  const ids = useWatchlist();
  const apps = useApplications();
  const [all, setAll] = useState<IPO[] | null>(null);

  useEffect(() => {
    listIPOs({ status: "all" }).then((d) => setAll(d.items), () => setAll([]));
  }, []);

  const byId = new Map((all ?? []).map((p) => [p.id, p]));
  const watched = ids.map((id) => byId.get(id)).filter((p): p is IPO => !!p);
  const applied = Object.entries(apps)
    .map(([id, a]) => ({ ipo: byId.get(id), app: a, id }))
    .sort((x, y) => y.app.updatedAt.localeCompare(x.app.updatedAt));

  const decided = applied.filter((a) => a.app.outcome !== "applied");
  const hit = decided.filter((a) => a.app.outcome === "allotted").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My IPOs</h1>
        <p className="mt-1 text-slate-600">Your applications and watchlist. Saved only in this browser.</p>
      </div>

      <Reminders />

      <Card>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">My applications</h2>
          {decided.length > 0 && (
            <span className="text-sm text-slate-500">
              Allotted in {hit} of {decided.length} ({Math.round((hit / decided.length) * 100)}%)
            </span>
          )}
        </div>
        {applied.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            On any IPO's page, mark "Applied" under Allotment to track it here. You'll get a reminder when allotment is out.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="pb-2 font-medium">IPO</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 text-right font-medium">Lots</th>
                  <th className="pb-2 text-right font-medium">Allotment</th>
                  <th className="pb-2 text-right font-medium">Listing</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applied.map(({ ipo, app, id }) => {
                  const gain = ipo?.listingPrice !== undefined && app.outcome === "allotted" ? (ipo.listingPrice - ipo.priceHigh) * app.lots * ipo.lotSize : undefined;
                  return (
                    <tr key={id}>
                      <td className="py-2.5">
                        {ipo ? (
                          <Link to={`/ipo/${id}`} className="font-medium hover:underline">
                            {ipo.name}
                          </Link>
                        ) : (
                          <span className="text-slate-400">{id} (no longer listed)</span>
                        )}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                            app.outcome === "allotted"
                              ? "bg-emerald-50 text-emerald-700"
                              : app.outcome === "not_allotted"
                                ? "bg-slate-100 text-slate-600"
                                : "bg-amber-50 text-amber-800"
                          }`}
                        >
                          {outcomeLabel[app.outcome]}
                        </span>
                        {app.outcome === "applied" && ipo?.allotmentOut && <span className="ml-2 text-xs font-medium text-emerald-700">Allotment out</span>}
                      </td>
                      <td className="py-2.5 text-right tabular">{app.lots}</td>
                      <td className="py-2.5 text-right">{ipo ? date(ipo.allotmentDate) : "—"}</td>
                      <td className="py-2.5 text-right tabular">
                        {gain !== undefined ? (
                          <span className={gain >= 0 ? "text-emerald-600" : "text-rose-600"}>
                            {gain >= 0 ? "+" : "−"}
                            {rupees(Math.abs(gain), true)}
                            {ipo?.listingGainPct !== undefined && <span className="ml-1 text-xs text-slate-500">({pct(ipo.listingGainPct)})</span>}
                          </span>
                        ) : ipo ? (
                          date(ipo.listingDate)
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        <button onClick={() => setApplication(id, null)} className="text-xs text-slate-400 hover:text-rose-600" aria-label="Remove application">
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div>
        <h2 className="mb-3 font-semibold">Watchlist</h2>
        {all === null ? (
          <div className="h-40 animate-pulse rounded-2xl bg-slate-200/60" />
        ) : watched.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-slate-500">Nothing here yet. Tap the star on any IPO to track it.</p>
            <Link to="/?status=all" className="mt-3 inline-block text-sm font-medium text-emerald-700 hover:underline">
              Browse IPOs →
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {watched.map((ipo) => (
              <IpoCard key={ipo.id} ipo={ipo} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

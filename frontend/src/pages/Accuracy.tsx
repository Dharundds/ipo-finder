import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAccuracy, type AccuracyResponse } from "../lib/api";
import { Card } from "../components/ui";
import { date, pct, rupees } from "../lib/format";

export default function Accuracy() {
  const [data, setData] = useState<AccuracyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getAccuracy().then(setData, (e) => setError(e.message));
  }, []);

  if (error) return <p className="py-16 text-center text-slate-600">{error}</p>;
  if (!data) return <div className="h-96 animate-pulse rounded-2xl bg-slate-200/60" />;
  const s = data.stats;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">How accurate is GMP?</h1>
        <p className="mt-1 max-w-3xl text-slate-600">
          For each recently listed IPO, the listing-day GMP implied a gain. Here's that prediction next to what actually happened on listing.
        </p>
      </div>
      {data.demo && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <strong>Demo data.</strong> Live sources are unavailable, so there's nothing real to score.
        </div>
      )}

      {s.count === 0 ? (
        <Card>
          <p className="text-sm text-slate-500">No listed IPOs with both a listing-day GMP and a listing price yet.</p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Average miss" value={`${s.meanAbsErrorPct?.toFixed(1)} pts`} hint="Gap between predicted and actual gain" />
            <Tile label="Right direction" value={`${s.directionCorrectPct}%`} hint="Gain vs loss called correctly" />
            <Tile label="Within ±5 pts" value={`${s.within5PctPct}%`} hint="Close enough to plan with" />
            <Tile label="Too optimistic" value={`${s.overestimatedPct}%`} hint="GMP predicted more than the listing gave" />
          </div>

          <Card>
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold">Last {s.count} listings</h2>
              <span className="text-xs text-slate-500">GMP source: InvestorGain, listing day</span>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm tabular">
                <thead>
                  <tr className="text-left text-xs text-slate-500">
                    <th className="pb-2 font-medium">IPO</th>
                    <th className="pb-2 font-medium">Listed</th>
                    <th className="pb-2 text-right font-medium">Issue</th>
                    <th className="pb-2 text-right font-medium">GMP</th>
                    <th className="pb-2 text-right font-medium">Predicted</th>
                    <th className="pb-2 text-right font-medium">Actual</th>
                    <th className="pb-2 pl-4 font-medium">Miss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...data.rows]
                    .sort((a, b) => (b.listingDate ?? "").localeCompare(a.listingDate ?? ""))
                    .map((r) => (
                      <tr key={r.id}>
                        <td className="py-2">
                          <Link to={`/ipo/${r.id}`} className="font-medium hover:underline">
                            {r.name}
                          </Link>
                          {r.type === "sme" && <span className="ml-2 rounded bg-violet-50 px-1.5 text-[10px] font-semibold text-violet-700">SME</span>}
                        </td>
                        <td className="py-2 text-slate-500">{date(r.listingDate)}</td>
                        <td className="py-2 text-right">{rupees(r.issuePrice)}</td>
                        <td className="py-2 text-right">{rupees(r.gmp)}</td>
                        <td className="py-2 text-right">{pct(r.predictedPct)}</td>
                        <td className={`py-2 text-right font-semibold ${r.actualPct >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{pct(r.actualPct)}</td>
                        <td className="py-2 pl-4">
                          <MissBar v={r.errorPct} />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Miss = predicted minus actual, in percentage points. Bars to the right mean GMP was too optimistic. Listing gain is measured at the
              opening (listing) price, not the day's close.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular">{value}</div>
      <div className="mt-0.5 text-xs text-slate-500">{hint}</div>
    </div>
  );
}

// Diverging bar centred on zero; ±20 pts fills the half-width.
function MissBar({ v }: { v: number }) {
  const w = Math.min(Math.abs(v) / 20, 1) * 50;
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-2 w-28 rounded-full bg-slate-100">
        <div className="absolute inset-y-0 left-1/2 w-px bg-slate-300" />
        <div
          className={`absolute inset-y-0 rounded-full ${v > 0 ? "bg-amber-500" : "bg-sky-600"}`}
          style={v > 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }}
        />
      </div>
      <span className="w-14 text-xs text-slate-600">
        {v > 0 ? "+" : ""}
        {v.toFixed(1)}
      </span>
    </div>
  );
}

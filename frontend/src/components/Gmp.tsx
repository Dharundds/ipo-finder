import { useMemo, useState } from "react";
import type { GMPPoint, IPO } from "../lib/api";
import { date, pct, rupees } from "../lib/format";
import { Card } from "./ui";

// Fixed series colours per source (validated: CVD ΔE 21, contrast ≥ 3:1 on white).
const SOURCE_STYLE: Record<string, { color: string; dash?: string }> = {
  InvestorGain: { color: "#0d9488" },
  IPOWatch: { color: "#7c3aed", dash: "5 4" },
};
const styleFor = (s: string) => SOURCE_STYLE[s] ?? { color: "#475569" };

export function GmpCompare({ ipo }: { ipo: IPO }) {
  const quotes = ipo.gmpQuotes ?? [];
  const sum = ipo.gmpSummary;
  if (quotes.length === 0)
    return (
      <Card>
        <h2 className="font-semibold">Grey market premium</h2>
        <p className="mt-2 text-sm text-slate-500">No GMP reported yet.</p>
      </Card>
    );
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="font-semibold">Grey market premium (aggregated)</h2>
          <p className="text-xs text-slate-500">Collected from {quotes.length === 1 ? "1 site" : `${quotes.length} sites`}. IPO Finder doesn't set or trade GMP.</p>
        </div>
        {sum && sum.sources > 1 && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${sum.spread === 0 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}
          >
            {sum.spread === 0 ? "Sources agree" : `Sources differ by ${rupees(sum.spread)}`}
          </span>
        )}
      </div>
      {sum ? (
        <div className="mt-2 flex items-baseline gap-3">
          <span className="text-3xl font-bold tabular">{rupees(sum.median)}</span>
          {ipo.priceHigh > 0 && <span className="text-sm text-slate-500">{pct((sum.median / ipo.priceHigh) * 100)} over issue price</span>}
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-500">Listed by the sources below, but no GMP is being quoted.</p>
      )}
      {sum && sum.sources > 1 && <p className="text-xs text-slate-500">Median of {sum.sources} sources</p>}

      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-500">
            <th className="pb-2 font-medium">Source</th>
            <th className="pb-2 text-right font-medium">GMP</th>
            <th className="hidden pb-2 text-right font-medium sm:table-cell">Range</th>
            <th className="pb-2 text-right font-medium">Updated</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {quotes.map((q) => (
            <tr key={q.source}>
              <td className="py-2">
                <a href={q.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-medium hover:underline">
                  <span className="size-2.5 rounded-full" style={{ background: styleFor(q.source).color }} />
                  {q.source} <span className="text-slate-400">↗</span>
                </a>
              </td>
              <td className="py-2 text-right font-semibold tabular">{q.gmp === null ? <span className="text-slate-400">—</span> : rupees(q.gmp)}</td>
              <td className="hidden py-2 text-right text-slate-500 tabular sm:table-cell">
                {q.low !== undefined && q.high !== undefined ? `${rupees(q.low)} – ${rupees(q.high)}` : "—"}
              </td>
              <td className="py-2 text-right text-xs text-slate-500">{q.updatedAt || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-slate-500">
        IPO Finder is an aggregator: we don't estimate GMP ourselves. We collect each site's number, show it here with a link, and use the
        median of them as the headline. GMP comes from unofficial dealer trades. Each site gathers it from different dealers at different times, so the numbers often disagree.
        "—" means the site isn't quoting a GMP, which is not the same as ₹0.
      </p>
    </Card>
  );
}

export function GmpHistory({ ipo }: { ipo: IPO }) {
  const pts = ipo.gmpHistory ?? [];
  const [hover, setHover] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  const { series, days, yMin, yMax } = useMemo(() => {
    // One value per source per day (last wins); labelled points kept for annotations.
    const bySource = new Map<string, Map<string, GMPPoint>>();
    for (const p of pts) {
      const m = bySource.get(p.source) ?? new Map();
      const prev = m.get(p.date);
      if (!prev || !prev.label || p.label) m.set(p.date, p);
      bySource.set(p.source, m);
    }
    const days = [...new Set(pts.map((p) => p.date))].sort();
    const vals = pts.map((p) => p.gmp);
    const lo = Math.min(0, ...vals);
    const hi = Math.max(1, ...vals);
    const pad = (hi - lo) * 0.12;
    return { series: [...bySource.entries()], days, yMin: lo === 0 ? 0 : lo - pad, yMax: hi + pad };
  }, [pts]);

  if (days.length < 2) return null;

  const W = 640, H = 220, L = 48, R = 16, T = 12, B = 28;
  const x = (d: string) => L + (days.indexOf(d) / (days.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B);
  const ticks = niceTicks(yMin, yMax, 4);

  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">GMP trend</h2>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          {series.map(([src]) => (
            <span key={src} className="inline-flex items-center gap-1.5">
              <svg width="18" height="6" aria-hidden>
                <line x1="0" y1="3" x2="18" y2="3" stroke={styleFor(src).color} strokeWidth="2" strokeDasharray={styleFor(src).dash} />
              </svg>
              {src}
            </span>
          ))}
          <button onClick={() => setShowTable((s) => !s)} className="text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline">
            {showTable ? "Chart" : "Table"}
          </button>
        </div>
      </div>

      {showTable ? (
        <table className="mt-3 w-full text-sm tabular">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="pb-2 font-medium">Date</th>
              <th className="pb-2 font-medium">Source</th>
              <th className="pb-2 text-right font-medium">GMP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {[...pts].reverse().map((p, i) => (
              <tr key={i}>
                <td className="py-1.5">
                  {date(p.date)} {p.label && <span className="text-xs text-slate-500">· {p.label}</span>}
                </td>
                <td className="py-1.5">{p.source}</td>
                <td className="py-1.5 text-right">{rupees(p.gmp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative mt-3">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`GMP trend for ${ipo.name}`} onMouseLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={t === 0 ? 1.5 : 1} />
                <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#64748b">
                  ₹{t}
                </text>
              </g>
            ))}
            {days.map((d, i) =>
              i === 0 || i === days.length - 1 || days.length <= 6 ? (
                <text key={d} x={x(d)} y={H - 8} textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"} fontSize="11" fill="#64748b">
                  {date(d).replace(/^\w+, /, "")}
                </text>
              ) : null,
            )}
            {hover !== null && <line x1={x(days[hover])} x2={x(days[hover])} y1={T} y2={H - B} stroke="#94a3b8" strokeDasharray="3 3" />}
            {series.map(([src, m]) => {
              const s = styleFor(src);
              const ordered = days.filter((d) => m.has(d)).map((d) => m.get(d)!);
              return (
                <g key={src}>
                  <polyline
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2"
                    strokeDasharray={s.dash}
                    strokeLinejoin="round"
                    points={ordered.map((p) => `${x(p.date)},${y(p.gmp)}`).join(" ")}
                  />
                  {ordered.map((p) => (
                    <circle key={p.date} cx={x(p.date)} cy={y(p.gmp)} r={hover !== null && days[hover] === p.date ? 5 : 4} fill={s.color} stroke="#fff" strokeWidth="2" />
                  ))}
                </g>
              );
            })}
            {days.map((d, i) => {
              const w = (W - L - R) / Math.max(1, days.length - 1);
              return <rect key={d} x={x(d) - w / 2} y={T} width={w} height={H - T - B} fill="transparent" onMouseEnter={() => setHover(i)} />;
            })}
          </svg>
          {hover !== null && (
            <div
              className="pointer-events-none absolute top-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md"
              style={{ left: `${(x(days[hover]) / W) * 100}%`, transform: `translateX(${hover > days.length / 2 ? "-105%" : "5%"})` }}
            >
              <div className="font-semibold">{date(days[hover])}</div>
              {series.map(([src, m]) => {
                const p = m.get(days[hover]);
                return p ? (
                  <div key={src} className="mt-1 flex items-center gap-2 tabular">
                    <span className="size-2 rounded-full" style={{ background: styleFor(src).color }} />
                    <span className="text-slate-600">{src}</span>
                    <span className="ml-auto font-semibold">{rupees(p.gmp)}</span>
                    {p.label && <span className="text-slate-400">{p.label}</span>}
                  </div>
                ) : null;
              })}
            </div>
          )}
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500">
        Open, close and listing-day points are published by InvestorGain. Other points are snapshots this portal saved each day it was running.
      </p>
    </Card>
  );
}

function niceTicks(min: number, max: number, count: number) {
  const span = max - min || 1;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

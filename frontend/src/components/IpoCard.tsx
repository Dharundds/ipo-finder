import { Link } from "react-router-dom";
import type { IPO } from "../lib/api";
import { crore, date, num, pct, priceBand, relative, rupees, times } from "../lib/format";
import { meetsTarget, useGmpTarget } from "../lib/prefs";
import { ApplyButton, Stat, StatusBadge, TypeBadge, WatchButton } from "./ui";

function keyDate(p: IPO) {
  switch (p.status) {
    case "open":
      return { label: "Closes", value: date(p.closeDate), hint: relative(p.closeDate) };
    case "upcoming":
      return { label: "Opens", value: date(p.openDate), hint: relative(p.openDate) };
    case "closed":
      return { label: "Allotment", value: date(p.allotmentDate), hint: `Lists ${date(p.listingDate)}` };
    default:
      return { label: "Listed on", value: date(p.listingDate, true), hint: relative(p.listingDate) };
  }
}

export function IpoCard({ ipo }: { ipo: IPO }) {
  const kd = keyDate(ipo);
  const target = useGmpTarget();
  const hitsTarget = target !== null && ipo.status !== "listed" && meetsTarget(ipo.estListingGainPct, target);
  return (
    <Link
      to={`/ipo/${ipo.id}`}
      className="group block rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
    >
      <div className="flex items-start gap-4">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-sm font-bold text-white">
          {ipo.name.slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-semibold text-slate-900 group-hover:text-emerald-700">{ipo.name}</h3>
            <TypeBadge type={ipo.type} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <StatusBadge status={ipo.status} />
            {ipo.allotmentOut && ipo.status !== "listed" && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">Allotment out</span>
            )}
            {hitsTarget && (
              <span className="rounded-full bg-emerald-600 px-2 py-0.5 font-medium text-white">
                GMP {pct(ipo.estListingGainPct!)} · meets your {target}% target
              </span>
            )}
            {ipo.sector && <span>{ipo.sector}</span>}
            {ipo.sector && <span aria-hidden>·</span>}
            <span>{ipo.exchanges.join(", ")}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <WatchButton id={ipo.id} compact />
          <span className="hidden sm:block">
            <ApplyButton ipo={ipo} size="sm" />
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 pt-4 sm:grid-cols-5">
        <Stat label="Price band" value={priceBand(ipo.priceLow, ipo.priceHigh)} />
        <Stat
          label="Min. investment"
          value={ipo.minInvestment ? rupees(ipo.minInvestment, true) : "TBA"}
          hint={ipo.lotSize ? `${num(ipo.minLots * ipo.lotSize)} shares` : undefined}
        />
        <Stat label="Issue size" value={ipo.issueSizeCr ? crore(ipo.issueSizeCr) : "TBA"} />
        <Stat label={kd.label} value={kd.value} hint={kd.hint} />
        {ipo.status === "listed" && ipo.listingGainPct !== undefined ? (
          <Stat
            label="Listing gain"
            value={<span className={ipo.listingGainPct >= 0 ? "text-emerald-600" : "text-rose-600"}>{pct(ipo.listingGainPct)}</span>}
            hint={ipo.listingPrice ? `Listed at ${rupees(ipo.listingPrice)}` : undefined}
          />
        ) : ipo.subscription ? (
          <Stat label="Subscribed" value={times(ipo.subscription.total)} hint={gmpHint(ipo)} />
        ) : ipo.gmp !== undefined ? (
          <Stat label="GMP (aggregated)" value={rupees(ipo.gmp)} hint={gmpHint(ipo, true)} />
        ) : (
          <Stat label="Subscribed" value="—" />
        )}
      </div>
    </Link>
  );
}

function gmpHint(ipo: IPO, pctOnly = false) {
  if (ipo.gmp === undefined) return ipo.subscription?.retail !== undefined ? `Retail ${times(ipo.subscription.retail)}` : undefined;
  const g = pctOnly ? (ipo.estListingGainPct !== undefined ? pct(ipo.estListingGainPct) : "") : `GMP ${rupees(ipo.gmp)}`;
  const n = ipo.gmpSummary?.sources ?? 0;
  if (n > 1 && ipo.gmpSummary!.spread > 0) return `${g} · median of ${n} sites, ±${rupees(ipo.gmpSummary!.spread / 2)}`;
  return n > 1 ? `${g} · ${n} sites agree` : n === 1 ? `${g} · 1 site` : g;
}

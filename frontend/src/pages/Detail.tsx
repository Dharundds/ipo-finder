import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getIPO, type IPO } from "../lib/api";
import { crore, date, daysFromToday, num, pct, priceBand, relative, rupees, times } from "../lib/format";
import { ApplyButton, Card, DemoBanner, Stat, StatusBadge, TypeBadge, WatchButton } from "../components/ui";
import { GmpCompare, GmpHistory } from "../components/Gmp";
import { AllotmentCard } from "../components/Allotment";

export default function Detail() {
  const { id = "" } = useParams();
  const [data, setData] = useState<{ item: IPO; demo: boolean; source: string; fetchedAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    setError(null);
    getIPO(id).then(setData, (e) => setError(e.message));
  }, [id]);

  if (error)
    return (
      <div className="py-16 text-center">
        <p className="text-slate-600">{error}</p>
        <Link to="/" className="mt-3 inline-block text-sm font-medium text-emerald-700 hover:underline">
          ← Back to all IPOs
        </Link>
      </div>
    );
  if (!data) return <div className="h-96 animate-pulse rounded-2xl bg-slate-200/60" />;

  const ipo = data.item;
  return (
    <div className="space-y-5">
      <Link to="/" className="text-sm font-medium text-slate-500 hover:text-slate-900">
        ← All IPOs
      </Link>

      <DemoBanner demo={data.demo} fetchedAt={data.fetchedAt} />

      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-lg font-bold text-white">
              {ipo.name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{ipo.name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                <StatusBadge status={ipo.status} />
                <TypeBadge type={ipo.type} />
                {ipo.allotmentOut && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Allotment out</span>}
                {ipo.sector && <span>{ipo.sector}</span>}
                {ipo.sector && <span aria-hidden>·</span>}
                <span>{ipo.exchanges.join(", ")}</span>
              </div>
              {ipo.about && <p className="mt-3 max-w-2xl text-sm text-slate-600">{ipo.about}</p>}
            </div>
          </div>
          <div className="flex gap-2">
            <WatchButton id={ipo.id} />
            <ApplyButton ipo={ipo} />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Price band" value={priceBand(ipo.priceLow, ipo.priceHigh)} hint={ipo.faceValue ? `Face value ₹${ipo.faceValue}` : undefined} />
          <Stat label="Lot size" value={ipo.lotSize ? `${num(ipo.lotSize)} shares` : "TBA"} hint={ipo.minLots > 1 ? `Min. ${ipo.minLots} lots` : undefined} />
          <Stat label="Min. investment" value={ipo.minInvestment ? rupees(ipo.minInvestment, true) : "TBA"} />
          <Stat
            label="Issue size"
            value={ipo.issueSizeCr ? crore(ipo.issueSizeCr) : "TBA"}
            hint={ipo.freshIssueCr || ipo.ofsCr ? `Fresh ${crore(ipo.freshIssueCr)} · OFS ${crore(ipo.ofsCr)}` : undefined}
          />
          {ipo.gmp !== undefined && ipo.status !== "listed" ? (
            <Stat
              label={ipo.gmpSummary && ipo.gmpSummary.sources > 1 ? `GMP · median of ${ipo.gmpSummary.sources} sites` : "GMP (aggregated)"}
              value={rupees(ipo.gmp)}
              hint={ipo.estListingGainPct !== undefined ? `≈ ${pct(ipo.estListingGainPct)}` : undefined}
            />
          ) : (
            <Stat label="GMP (unofficial)" value="—" />
          )}
          {ipo.status === "listed" && ipo.listingPrice !== undefined ? (
            <Stat
              label="Listing price"
              value={rupees(ipo.listingPrice)}
              hint={
                ipo.listingGainPct !== undefined && (
                  <span className={ipo.listingGainPct >= 0 ? "text-emerald-600" : "text-rose-600"}>{pct(ipo.listingGainPct)}</span>
                )
              }
            />
          ) : (
            <Stat label="Listing" value={date(ipo.listingDate)} hint={relative(ipo.listingDate)} />
          )}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Timeline ipo={ipo} />
          <GmpCompare ipo={ipo} />
          <GmpHistory ipo={ipo} />
          <Subscription ipo={ipo} />
          {ipo.financials && ipo.financials.length > 0 && <Financials ipo={ipo} />}
        </div>
        <div className="space-y-5">
          <Calculator ipo={ipo} />
          <AllotmentCard ipo={ipo} />
          <Card>
            <h2 className="font-semibold">Issue details</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              {ipo.reservation.retail > 0 && (
                <Row
                  k="Reservation"
                  v={ipo.reservation.qib ? `QIB ${ipo.reservation.qib}% · NII ${ipo.reservation.nii}% · Retail ${ipo.reservation.retail}%` : `Retail ${ipo.reservation.retail}%`}
                />
              )}
              <Row k="Registrar" v={ipo.registrar || "—"} />
              <Row k="Lead managers" v={ipo.leadManagers?.join(", ") || "—"} />
              <Row k="Max retail bid" v={ipo.lotSize ? `${ipo.maxRetailLots} lots (≤ ₹2,00,000)` : "—"} />
            </dl>
          </Card>
          {ipo.sourceLinks && ipo.sourceLinks.length > 0 && (
            <Card>
              <h2 className="font-semibold">Data sources</h2>
              <div className="mt-2 flex flex-col gap-1.5 text-sm">
                {ipo.sourceLinks.map((l) => (
                  <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="font-medium text-emerald-700 hover:underline">
                    {l.name} ↗
                  </a>
                ))}
              </div>
              <p className="mt-2 text-xs text-slate-500">Dates, price and lot size come from these sites. Verify against the RHP before applying.</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-500">{k}</dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
}

function Timeline({ ipo }: { ipo: IPO }) {
  const steps = [
    { label: "Bidding opens", d: ipo.openDate },
    { label: "Bidding closes", d: ipo.closeDate },
    { label: "Allotment", d: ipo.allotmentDate },
    { label: "Refunds", d: ipo.refundDate },
    { label: "Shares in demat", d: ipo.dematDate },
    { label: "Listing", d: ipo.listingDate },
  ];
  const nextIdx = steps.findIndex((s) => (daysFromToday(s.d) ?? 1) >= 0);
  return (
    <Card>
      <h2 className="font-semibold">Timeline</h2>
      <ol className="mt-4 grid grid-cols-2 gap-y-5 sm:grid-cols-6">
        {steps.map((s, i) => {
          const done = nextIdx === -1 || i < nextIdx;
          const current = i === nextIdx;
          return (
            <li key={s.label} className="relative pr-2">
              <div className="flex items-center">
                <span
                  className={`z-10 size-3.5 rounded-full ring-4 ${
                    done ? "bg-emerald-500 ring-emerald-100" : current ? "bg-white ring-emerald-400" : "bg-slate-200 ring-slate-100"
                  }`}
                />
                {i < steps.length - 1 && <span className={`hidden h-0.5 flex-1 sm:block ${done ? "bg-emerald-300" : "bg-slate-200"}`} />}
              </div>
              <div className="mt-2 text-xs text-slate-500">{s.label}</div>
              <div className={`text-sm font-semibold ${current ? "text-emerald-700" : ""}`}>{date(s.d)}</div>
              {current && <div className="text-xs text-emerald-700">{relative(s.d)}</div>}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-xs text-slate-500">Bidding typically runs 10:00 AM to 5:00 PM IST. UPI mandates must be approved by 5:00 PM on the closing day.</p>
    </Card>
  );
}

function Subscription({ ipo }: { ipo: IPO }) {
  const s = ipo.subscription;
  if (!s)
    return (
      <Card>
        <h2 className="font-semibold">Subscription</h2>
        <p className="mt-2 text-sm text-slate-500">Subscription data appears once bidding opens on {date(ipo.openDate)}.</p>
      </Card>
    );
  const rows = (
    [
      { k: "QIB", v: s.qib },
      { k: "NII (HNI)", v: s.nii },
      { k: "Retail", v: s.retail },
      { k: "Employee", v: s.employee },
    ] as { k: string; v?: number }[]
  ).filter((r): r is { k: string; v: number } => r.v !== undefined);
  // Log scale so 1x and 300x both stay readable.
  const max = Math.max(...rows.map((r) => r.v), s.total, 1);
  const w = (v: number) => `${Math.max(2, (Math.log10(1 + v) / Math.log10(1 + max)) * 100)}%`;
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Subscription</h2>
        {s.updatedAt && <span className="text-xs text-slate-500">Updated {s.updatedAt}</span>}
      </div>
      <div className="mt-1 text-3xl font-bold tabular">{times(s.total)}</div>
      <div className="text-sm text-slate-500">overall</div>
      <div className="mt-4 space-y-3">
        {rows.map((r) => (
          <div key={r.k}>
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">{r.k}</span>
              <span className="tabular font-semibold">{times(r.v)}</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-slate-100">
              <div className={`h-2 rounded-full ${r.v >= 1 ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: w(r.v) }} />
            </div>
          </div>
        ))}
      </div>
      {rows.length === 0 && <p className="mt-3 text-xs text-slate-500">Category-wise figures (QIB / NII / Retail) aren't available from the current sources.</p>}
      {s.retail !== undefined && s.retail > 1 && ipo.type === "mainboard" && (
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          Retail is {times(s.retail)} subscribed, so allotment is by lottery: roughly 1 in {Math.ceil(s.retail)} retail applicants gets one lot. Applying for
          more than one lot doesn't improve your odds.
        </p>
      )}
    </Card>
  );
}

function Financials({ ipo }: { ipo: IPO }) {
  const fs = ipo.financials!;
  const max = Math.max(...fs.map((f) => f.revenueCr));
  return (
    <Card>
      <h2 className="font-semibold">Financials (₹ Cr)</h2>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm tabular">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="pb-2 font-medium">Year</th>
              <th className="pb-2 font-medium">Revenue</th>
              <th className="pb-2 text-right font-medium">Profit</th>
              <th className="pb-2 text-right font-medium">Margin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {fs.map((f) => (
              <tr key={f.year}>
                <td className="py-2 font-medium">{f.year}</td>
                <td className="py-2">
                  <div className="flex items-center gap-2">
                    <div className="h-2 rounded-full bg-teal-500" style={{ width: `${(f.revenueCr / max) * 120}px` }} />
                    {num(f.revenueCr)}
                  </div>
                </td>
                <td className={`py-2 text-right ${f.profitCr < 0 ? "text-rose-600" : ""}`}>{num(f.profitCr)}</td>
                <td className="py-2 text-right text-slate-500">{f.revenueCr ? `${((f.profitCr / f.revenueCr) * 100).toFixed(1)}%` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Calculator({ ipo }: { ipo: IPO }) {
  const [lots, setLots] = useState(ipo.minLots);
  const price = ipo.priceHigh;
  const amount = lots * ipo.lotSize * price;
  const est = useMemo(() => {
    const ref = ipo.status === "listed" ? ipo.listingPrice : ipo.gmp !== undefined ? price + ipo.gmp : undefined;
    return ref !== undefined ? (ref - price) * lots * ipo.lotSize : undefined;
  }, [ipo, lots, price]);

  if (!ipo.lotSize || !price)
    return (
      <Card>
        <h2 className="font-semibold">Investment calculator</h2>
        <p className="mt-2 text-sm text-slate-500">Available once the price band and lot size are announced.</p>
      </Card>
    );

  const maxLots = Math.max(ipo.minLots, ipo.maxRetailLots);
  return (
    <Card>
      <h2 className="font-semibold">Investment calculator</h2>
      <p className="text-xs text-slate-500">At the upper band (cut-off) of {rupees(price)}</p>
      <div className="mt-4 flex items-center justify-between">
        <span className="text-sm text-slate-600">Lots</span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setLots((l) => Math.max(ipo.minLots, l - 1))}
            className="size-8 rounded-lg border border-slate-200 text-lg leading-none hover:bg-slate-50 disabled:opacity-40"
            disabled={lots <= ipo.minLots}
            aria-label="Fewer lots"
          >
            −
          </button>
          <span className="w-8 text-center font-semibold tabular">{lots}</span>
          <button
            onClick={() => setLots((l) => Math.min(maxLots, l + 1))}
            className="size-8 rounded-lg border border-slate-200 text-lg leading-none hover:bg-slate-50 disabled:opacity-40"
            disabled={lots >= maxLots}
            aria-label="More lots"
          >
            +
          </button>
        </div>
      </div>
      <input
        type="range"
        min={ipo.minLots}
        max={maxLots}
        value={lots}
        onChange={(e) => setLots(Number(e.target.value))}
        className="mt-3 w-full accent-emerald-600"
        aria-label="Lots"
      />
      <dl className="mt-3 space-y-2 text-sm">
        <Row k="Shares" v={num(lots * ipo.lotSize)} />
        <Row k="Amount blocked" v={rupees(amount, true)} />
        {est !== undefined && (
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">{ipo.status === "listed" ? "Gain at listing price" : "Est. gain at GMP"}</dt>
            <dd className={`text-right font-semibold ${est >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
              {est >= 0 ? "+" : "−"}
              {rupees(Math.abs(est), true)}
            </dd>
          </div>
        )}
      </dl>
      <p className="mt-3 text-xs text-slate-500">
        {ipo.type === "sme"
          ? `SME issues require at least ${ipo.minLots} lots per application.`
          : `Retail investors can bid up to ${ipo.maxRetailLots} lots (₹2 lakh cap).`}{" "}
        GMP estimates are unofficial and often wrong.
      </p>
    </Card>
  );
}

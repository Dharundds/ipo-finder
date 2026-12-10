import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listIPOs, type ListResponse, type IPO } from "../lib/api";
import { useApplications } from "../lib/applications";
import { usePan } from "../lib/pan";
import { date } from "../lib/format";
import { isAllotmentOut, MyApplication } from "../components/Allotment";
import { CheckLink, PanForm, PanSummary } from "../components/Pan";
import { Card, DemoBanner, TypeBadge } from "../components/ui";

export default function Allotment() {
  const pan = usePan();
  const apps = useApplications();
  const [data, setData] = useState<ListResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    listIPOs({ status: "all" }).then(setData, (e) => setError(e.message));
  }, []);

  // IPOs the user applied to come first; the rest keep their order.
  const mineFirst = (a: IPO, b: IPO) => Number(!!apps[b.id]) - Number(!!apps[a.id]);
  const items = data?.items ?? [];
  const ready = items.filter((p) => p.status === "closed" && isAllotmentOut(p)).sort(mineFirst);
  const waiting = items.filter((p) => p.status === "closed" && !isAllotmentOut(p)).sort(mineFirst);
  const listed = items.filter((p) => p.status === "listed").sort(mineFirst);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Check allotment</h1>
        <p className="mt-1 text-slate-600">
          Press Check and we copy your PAN and open the official site. Paste it there, fill in the CAPTCHA, then save your result here.
        </p>
      </div>

      {data && <DemoBanner demo={data.demo} fetchedAt={data.fetchedAt} />}

      <Card>{pan ? <PanSummary /> : <PanForm />}</Card>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Couldn't load IPOs: {error}.</div>
      ) : !data ? (
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200/60" />
      ) : (
        <>
          <section>
            <h2 className="mb-3 font-semibold">Ready to check ({ready.length})</h2>
            {ready.length === 0 ? (
              <p className="text-sm text-slate-500">No allotments are out right now.</p>
            ) : (
              <div className="space-y-3">
                {ready.map((p) => (
                  <Row key={p.id} ipo={p} applied={!!apps[p.id]} />
                ))}
              </div>
            )}
          </section>

          {waiting.length > 0 && (
            <section>
              <h2 className="mb-3 font-semibold">Not out yet ({waiting.length})</h2>
              <Card className="divide-y divide-slate-100 !py-1">
                {waiting.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <Link to={`/ipo/${p.id}`} className="font-medium hover:underline">
                      {p.name}
                      {apps[p.id] && <Applied />}
                    </Link>
                    <span className="shrink-0 text-slate-500">Expected {date(p.allotmentDate)}</span>
                  </div>
                ))}
              </Card>
            </section>
          )}

          {listed.length > 0 && (
            <details>
              <summary className="cursor-pointer font-semibold">Already listed ({listed.length})</summary>
              <p className="mt-2 text-sm text-slate-500">Registrars may remove older results.</p>
              <div className="mt-3 space-y-3">
                {listed.map((p) => (
                  <Row key={p.id} ipo={p} applied={!!apps[p.id]} />
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </div>
  );
}

const Applied = () => <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">You applied</span>;

function Row({ ipo, applied }: { ipo: IPO; applied: boolean }) {
  const [main, ...others] = ipo.allotmentLinks ?? [];
  return (
    <Card>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/ipo/${ipo.id}`} className="font-semibold hover:underline">
              {ipo.name}
            </Link>
            <TypeBadge type={ipo.type} />
            {applied && <Applied />}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {ipo.registrar ? `Registrar: ${ipo.registrar}` : "Registrar not known"} · Allotment {date(ipo.allotmentDate)}
          </p>
        </div>
        {main && (
          <div className="flex flex-col gap-1.5 sm:items-end">
            <CheckLink
              link={main}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Check on {main.name.replace(" allotment status", "").replace(/ \(.*/, "")} ↗
            </CheckLink>
            <div className="flex gap-3 text-xs">
              {others.map((l) => (
                <CheckLink key={l.url} link={l} className="font-medium text-slate-600 hover:underline">
                  {l.name.replace(" allotment status", "")} ↗
                </CheckLink>
              ))}
            </div>
          </div>
        )}
      </div>
      <MyApplication ipo={ipo} />
    </Card>
  );
}

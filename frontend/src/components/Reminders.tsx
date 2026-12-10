import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listIPOs, type IPO } from "../lib/api";
import { useApplications } from "../lib/applications";
import { useWatchlist } from "../lib/watchlist";
import { daysFromToday } from "../lib/format";

export interface Reminder {
  ipo: IPO;
  text: string;
  tone: "action" | "info";
}

// What needs attention today for IPOs the user watches or applied to.
export function remindersFor(ipos: IPO[], watched: string[], applied: Record<string, { outcome: string }>): Reminder[] {
  const out: Reminder[] = [];
  for (const p of ipos) {
    const app = applied[p.id];
    if (!watched.includes(p.id) && !app) continue;
    const close = daysFromToday(p.closeDate);
    const open = daysFromToday(p.openDate);
    const allot = daysFromToday(p.allotmentDate);
    const list = daysFromToday(p.listingDate);
    if (p.status === "open" && close === 0)
      out.push({ ipo: p, text: app ? "Bidding closes today. Approve your UPI mandate by 5 PM." : "Last day to apply (closes 5 PM)", tone: "action" });
    else if (p.status === "upcoming" && open === 1) out.push({ ipo: p, text: "Opens tomorrow", tone: "info" });
    else if (p.status === "upcoming" && open === 0) out.push({ ipo: p, text: "Opens today at 10 AM", tone: "info" });
    if (app?.outcome === "applied" && (p.allotmentOut || (allot !== null && allot <= 0)))
      out.push({ ipo: p, text: "Allotment is out. Check whether you got shares.", tone: "action" });
    else if (app?.outcome === "applied" && allot === 1) out.push({ ipo: p, text: "Allotment expected tomorrow", tone: "info" });
    if (list === 0 && (app?.outcome === "allotted" || watched.includes(p.id))) out.push({ ipo: p, text: "Lists today", tone: "info" });
  }
  return out;
}

export function Reminders() {
  const watched = useWatchlist();
  const apps = useApplications();
  const [ipos, setIpos] = useState<IPO[]>([]);
  const has = watched.length > 0 || Object.keys(apps).length > 0;

  useEffect(() => {
    if (has) listIPOs({ status: "all" }).then((d) => setIpos(d.items), () => {});
  }, [has]);

  const items = remindersFor(ipos, watched, apps);
  if (items.length === 0) return null;
  return (
    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
      <h2 className="text-sm font-semibold text-emerald-900">Today for your IPOs</h2>
      <ul className="mt-2 space-y-1.5">
        {items.map((r, i) => (
          <li key={i} className="flex items-center gap-2 text-sm">
            <span className={`size-1.5 shrink-0 rounded-full ${r.tone === "action" ? "bg-amber-500" : "bg-emerald-500"}`} />
            <Link to={`/ipo/${r.ipo.id}`} className="font-medium hover:underline">
              {r.ipo.name}
            </Link>
            <span className="text-slate-600">{r.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

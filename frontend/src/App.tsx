import { useEffect, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import Home from "./pages/Home";
import Detail from "./pages/Detail";
import Watchlist from "./pages/Watchlist";
import Allotment from "./pages/Allotment";
import Accuracy from "./pages/Accuracy";
import { pruneWatch, useWatchlist } from "./lib/watchlist";
import { listIPOs } from "./lib/api";
import { useApplications } from "./lib/applications";

export default function App() {
  const watch = useWatchlist();
  const apps = useApplications();
  const [known, setKnown] = useState<Set<string> | null>(null);

  // Load the ids of every IPO we have data for. Refetch when a starred id is
  // unknown (data may have refreshed since), then drop stars that still aren't
  // there, such as demo IPOs starred before live data was available.
  const unknown = known === null || watch.some((id) => !known.has(id));
  useEffect(() => {
    if (!unknown) return;
    let live = true;
    listIPOs({ status: "all" }).then(
      (d) => {
        if (!live) return;
        const ids = new Set(d.items.map((p) => p.id));
        setKnown(ids);
        if (!d.demo && ids.size > 0) pruneWatch(ids);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [unknown, watch]);

  // Same rule as the My IPOs page: starred IPOs we have data for, plus every application.
  const mine = known === null ? 0 : new Set([...watch.filter((id) => known.has(id)), ...Object.keys(apps)]).size;
  const nav = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap rounded-lg px-2.5 py-1.5 sm:px-3 text-sm font-medium ${isActive ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <NavLink to="/" className="flex items-center gap-2 font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 16l5-6 4 3 7-8" />
              </svg>
            </span>
            IPO Finder
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">INDIA</span>
          </NavLink>
          <nav className="-mx-1 flex max-w-full items-center gap-1 overflow-x-auto">
            <NavLink to="/" end className={nav}>
              IPOs
            </NavLink>
            <NavLink to="/allotment" className={nav}>
              Allotment
            </NavLink>
            <NavLink to="/gmp-accuracy" className={nav}>
              GMP accuracy
            </NavLink>
            <NavLink to="/watchlist" className={nav}>
              My IPOs{mine > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-slate-900">{mine}</span>}
            </NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/ipo/:id" element={<Detail />} />
          <Route path="/watchlist" element={<Watchlist />} />
          <Route path="/allotment" element={<Allotment />} />
          <Route path="/gmp-accuracy" element={<Accuracy />} />
          <Route path="*" element={<p className="py-20 text-center text-slate-500">Page not found.</p>} />
        </Routes>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-5 text-xs leading-relaxed text-slate-500">
          IPO Finder is an aggregator: it collects IPO data and grey market premium (GMP) from public sites and links to each source. It is not a
          SEBI-registered adviser or broker, and nothing here is investment advice. GMP is unofficial and unregulated. Always read the RHP and apply through your own broker or bank.
        </div>
      </footer>
    </div>
  );
}

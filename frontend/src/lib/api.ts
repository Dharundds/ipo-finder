export type Status = "upcoming" | "open" | "closed" | "listed";
export type IpoType = "mainboard" | "sme";

export interface Subscription {
  qib?: number;
  nii?: number;
  retail?: number;
  employee?: number;
  total: number;
  updatedAt?: string;
}

export interface Link {
  name: string;
  url: string;
}

export interface GMPQuote {
  source: string;
  url: string;
  gmp: number | null;
  low?: number;
  high?: number;
  updatedAt?: string;
}

export interface GMPSummary {
  median: number;
  min: number;
  max: number;
  spread: number;
  sources: number;
}

export interface GMPPoint {
  date: string;
  gmp: number;
  source: string;
  label?: string;
}

export interface Financial {
  year: string;
  revenueCr: number;
  profitCr: number;
  assetsCr: number;
}

export interface IPO {
  id: string;
  name: string;
  symbol: string;
  sector: string;
  about: string;
  type: IpoType;
  exchanges: string[];
  priceLow: number;
  priceHigh: number;
  faceValue: number;
  lotSize: number;
  minLots: number;
  issueSizeCr: number;
  freshIssueCr: number;
  ofsCr: number;
  reservation: { qib: number; nii: number; retail: number };
  openDate: string | null;
  closeDate: string | null;
  allotmentDate: string | null;
  refundDate: string | null;
  dematDate: string | null;
  listingDate: string | null;
  status: Status;
  subscription?: Subscription;
  gmp?: number;
  gmpQuotes?: GMPQuote[];
  gmpSummary?: GMPSummary;
  gmpHistory?: GMPPoint[];
  listingDayGmp?: number;
  listingPrice?: number;
  allotmentOut: boolean;
  allotmentLinks?: Link[];
  sourceLinks?: Link[];
  detailLoaded: boolean;
  registrar: string;
  leadManagers: string[] | null;
  financials?: Financial[];
  minInvestment: number;
  maxRetailLots: number;
  estListingGainPct?: number;
  listingGainPct?: number;
  source: string;
}

export interface ListResponse {
  items: IPO[];
  counts: Partial<Record<Status, number>>;
  source: string;
  demo: boolean;
  fetchedAt: string;
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return res.json();
}

// Built for GitHub Pages (VITE_STATIC=1) there is no API: the site reads JSON
// files that the scheduled job published next to it. Otherwise it asks the Go API.
const STATIC = import.meta.env.VITE_STATIC === "1";

// Several components ask for the same file; share one download for a minute.
const cache = new Map<string, { at: number; data: Promise<unknown> }>();

function getFile<T>(name: string): Promise<T> {
  const hit = cache.get(name);
  if (hit && Date.now() - hit.at < 60_000) return hit.data as Promise<T>;
  const data = fetch(`${import.meta.env.BASE_URL}data/${name}`, { cache: "no-cache" }).then((res) => {
    if (res.status === 404) throw new Error("IPO not found");
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res.json();
  });
  data.catch(() => cache.delete(name));
  cache.set(name, { at: Date.now(), data });
  return data as Promise<T>;
}

// The files can be a while old, so work out the status now rather than trust
// the saved one. Same rule as ComputeStatus in backend/ipo/model.go: bidding
// runs 10:00 on the open date to 17:00 on the close date, India time.
function statusNow(p: IPO): Status {
  const at = (day: string | null, hour: number) => (day ? Date.parse(`${day}T${hour}:00:00+05:30`) : null);
  const now = Date.now();
  const opens = at(p.openDate, 10);
  const closes = at(p.closeDate, 17);
  const lists = at(p.listingDate, 10);
  if (opens === null || now < opens) return "upcoming";
  if (closes !== null && now < closes) return "open";
  return lists !== null && now >= lists ? "listed" : "closed";
}

const withStatus = (p: IPO): IPO => ({ ...p, status: statusNow(p) });
const rank: Record<Status, number> = { open: 0, upcoming: 1, closed: 2, listed: 3 };

export async function listIPOs(params: { status?: string; type?: string; q?: string }): Promise<ListResponse> {
  if (!STATIC) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v && v !== "all" && qs.set(k, v));
    return get<ListResponse>(`/api/ipos?${qs}`);
  }
  // No API to filter for us, so filter here, the same way backend/main.go does.
  const file = await getFile<ListResponse>("ipos.json");
  const q = params.q?.trim().toLowerCase() ?? "";
  const matching = file.items
    .map(withStatus)
    .filter((p) => !params.type || params.type === "all" || p.type === params.type)
    .filter((p) => !q || `${p.name} ${p.sector} ${p.symbol}`.toLowerCase().includes(q))
    .sort((a, b) => rank[a.status] - rank[b.status]);
  const counts: ListResponse["counts"] = {};
  for (const p of matching) counts[p.status] = (counts[p.status] ?? 0) + 1;
  const items = matching.filter((p) => !params.status || params.status === "all" || p.status === params.status);
  return { ...file, items, counts };
}

type IPOResponse = { item: IPO; demo: boolean; source: string; fetchedAt: string };

export async function getIPO(id: string): Promise<IPOResponse> {
  if (!STATIC) return get<IPOResponse>(`/api/ipos/${encodeURIComponent(id)}`);
  const file = await getFile<IPOResponse>(`ipo/${encodeURIComponent(id)}.json`);
  return { ...file, item: withStatus(file.item) };
}

export interface AccuracyRow {
  id: string;
  name: string;
  type: IpoType;
  listingDate: string;
  issuePrice: number;
  gmp: number;
  predictedPct: number;
  actualPct: number;
  errorPct: number;
}

export interface AccuracyResponse {
  rows: AccuracyRow[];
  stats: {
    count: number;
    meanAbsErrorPct?: number;
    directionCorrectPct?: number;
    within5PctPct?: number;
    overestimatedPct?: number;
  };
  demo: boolean;
  source: string;
}

export function getAccuracy() {
  return STATIC ? getFile<AccuracyResponse>("gmp-accuracy.json") : get<AccuracyResponse>("/api/gmp-accuracy");
}

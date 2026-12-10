# IPO Finder (India)

Track Mainboard and SME IPOs on NSE/BSE: open, upcoming, allotment-pending and listed issues, with price band, lot size, subscription, GMP, timeline, an investment calculator, a watchlist, and Apply buttons that link out to brokers.

- `backend/`: Go API (standard library plus `golang.org/x/net/html`)
- `frontend/`: React + Vite + TypeScript + Tailwind

## Run

```bash
cd backend && go run .            # API on :8080
cd frontend && npm install && npm run dev   # web on :5173, proxies /api to :8080
```

For a single-server setup, run `npm run build` in `frontend/`. The Go server then serves the app from `frontend/dist` on :8080, sending unknown paths to `index.html` so deep links and reloads work. If no build exists, any non-API path on :8080 redirects to the Vite dev server (`WEB_DEV_URL`, default `http://localhost:5173`). Rebuild after frontend changes, or delete `dist` while developing.

## Publish on GitHub

`.github/workflows/site.yml` collects data every 30 minutes and publishes a static copy of the site on GitHub Pages, with no server. [HOW-IT-WORKS.md](HOW-IT-WORKS.md) explains it step by step.

## API

| Endpoint | Notes |
|---|---|
| `GET /api/ipos?status=open\|upcoming\|closed\|listed\|all&type=mainboard\|sme&q=` | Sorted list plus per-status counts |
| `GET /api/ipos/{id}` | One IPO |
| `GET /api/gmp-accuracy` | Listing-day GMP vs actual listing gain |
| `GET /api/health` | Active source, last fetch, last error |

The server works out status from the dates in IST. Bidding runs from 10:00 on the open date to 17:00 on the close date. It also computes the minimum investment, the maximum retail lots under the ₹2 lakh cap, and the GMP or listing gain %.

## Data sources

The API starts with **live data** by default and refreshes it in the background every 20 minutes (`IPO_REFRESH`, minimum 5m). Requests never wait on a website.

| Source | Used for |
|---|---|
| [InvestorGain live GMP report](https://www.investorgain.com/report/live-ipo-gmp/331/) | Base IPO list: dates, upper price, lot, issue size, total subscription, GMP and range, open/close/listing-day GMP, "Allotted" flag, listing % |
| [IPOWatch GMP page](https://ipowatch.in/ipo-grey-market-premium-latest-ipo-gmp/) | Second GMP quote, full price band, exact listing prices |
| IPOWatch IPO detail page | Fetched only when someone opens that IPO, then cached for 24h: registrar, lead managers, retail min/max lots, face value, fresh/OFS split, financials |

- Both sites' `robots.txt` allowed general crawlers on these pages as of 2026-12-09. Check their terms of use before running this publicly or commercially.
- Requests carry an honest User-Agent (`IPO_USER_AGENT`).
- Rows from the two sites are merged only when the names match **and** the upper price or open date agrees. Unmatched rows stay single-source.
- If the live fetch fails before it has ever succeeded, the API serves fictional demo data, and the UI shows a "Demo data" banner. Force demo mode with `IPO_SOURCE=demo`.
- GMP snapshots are saved daily to `backend/data/gmp_history.json` (`IPO_HISTORY_FILE`) to build the trend chart.
- Category-wise subscription (QIB/NII/Retail) isn't available from these sources, so only the total is shown.

## GMP target

Pick "GMP ≥ 15%" (or 5–50%) next to the filters to see only IPOs whose aggregated GMP is at least that far above the
issue price. IPOs with no GMP yet are hidden; listed IPOs are never filtered. The target is saved in the browser, and
matching IPOs get a "meets your target" badge everywhere.

## Allotment

The registrar sites (and BSE/NSE) need PAN or application number plus a CAPTCHA, so the portal links to them rather than checking for users. `backend/ipo/allotment.go` maps each registrar's name to its allotment page; BSE and NSE are always offered too. "My applications" (applied / allotted / not allotted, lots) is stored only in the browser and drives the "Today for your IPOs" reminders.

The **Allotment** page (`/allotment`) copies the user's PAN to the clipboard and opens the registrar's page, where they paste it and fill in the CAPTCHA themselves. The PAN lives only in this browser's localStorage (or in memory, if "Remember" is off). It is never put in a URL or request, and is only copied for the sites listed in `frontend/src/lib/pan.ts`. The built site's Content-Security-Policy limits requests to its own address.

## GMP accuracy

`GET /api/gmp-accuracy` compares the listing-day GMP with the actual listing gain for recently listed IPOs.

Not investment advice. GMP is unofficial.

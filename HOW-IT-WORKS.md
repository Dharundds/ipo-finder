# How IPO Finder works on GitHub

GitHub Pages can only hand out files; it can't run a program for each visitor.
So we do the work ahead of time: a scheduled job collects the data, saves it as
files, and publishes those files together with the website.

```
InvestorGain, IPOWatch
        │  1. COLLECT   Go code reads their pages and writes data files
        ▼
  ipos.json, ipo/….json
        │  2. BUILD     React code becomes plain web files; data goes inside
        ▼
  website + data
        │  3. DEPLOY    GitHub Pages puts it online
        ▼
  your visitors' browsers
```

The job is described in [`.github/workflows/site.yml`](.github/workflows/site.yml).
It runs in three cases: every 30 minutes from 7:37 am to 10:07 pm India time
(GitHub may start it late), whenever you push code to `main`, and whenever you
press **Run workflow**.

## Words you'll meet

| Word | Meaning |
|---|---|
| **Repository (repo)** | Your project folder, stored on GitHub |
| **Commit / push** | Save a version of your code / send it to GitHub |
| **Branch** | A separate line of versions. We use `main` for code and `data` for GMP history |
| **GitHub Actions** | GitHub's service for running jobs on temporary computers |
| **Workflow** | The file that tells Actions what to run and when |
| **GitHub Pages** | GitHub's free website hosting |
| **JSON** | A plain text format for data. Open any `.json` file and you can read it |

## Step 1: Collect

`go run . export` ([`backend/export.go`](backend/export.go)) does this once, then exits:

1. Downloads the GMP pages of InvestorGain and IPOWatch.
2. Matches the same IPO on both sites: the names must match, and so must the price or opening date.
3. Works out the median GMP and the status (open, upcoming and so on).
4. Reads up to 12 IPO detail pages (registrar, lots, financials), pausing 2 seconds between them. Each is remembered for a day, or 14 days once listed.
5. Writes the data files.

Each temporary computer is deleted afterwards, so whatever must be remembered
is saved on the `data` branch: `gmp_history.json` (one GMP reading per site per
day, for the trend chart) and `details.json` (the detail pages already read).

## Step 2: Build

Browsers can't run our React code as written. `npm run build` turns it into
plain HTML, CSS and JavaScript. Two settings make it fit GitHub Pages:

- `VITE_STATIC=1`: read the data files instead of asking the Go server ([`frontend/src/lib/api.ts`](frontend/src/lib/api.ts)).
- `VITE_BASE=/ipo-finder/`: the site lives under `/ipo-finder/`, not at the top of the address.

## Step 3: Deploy

GitHub Pages publishes the result. When someone visits, their browser downloads
the site and `ipos.json`, then does the searching and filtering itself. It also
recalculates each IPO's status from its dates, so "open" and "closed" stay
right between runs. Watchlist, applications and GMP target never leave the browser.

## When something goes wrong

If a step fails, nothing is published and **the last good site stays online**.
Open the **Actions** tab on GitHub; a red ✗ marks the failed run, and clicking
it shows which step failed.

| Failed step | Likely reason |
|---|---|
| Collect IPO and GMP data | InvestorGain blocked GitHub or changed its page |
| Build | A mistake in the website code |
| Deploy | Pages isn't set to "GitHub Actions" in the repo's Settings |

If only IPOWatch fails, the run still succeeds with InvestorGain's GMP alone;
the log says `ipowatch:` followed by the reason. If the data gets more than a
day old, the site shows an "Old data" warning.

## Try it on your own computer

Collect real data and look at the files:

```bash
cd backend && go run . export -out /tmp/ipo-data -state data
```

Work on the site itself as before, with the Go server and `npm run dev` (see
[README](README.md#run)).

If updates simply stop, GitHub may have paused the schedule, which it does to
repos with no activity for 60 days. Re-enable it in the **Actions** tab.

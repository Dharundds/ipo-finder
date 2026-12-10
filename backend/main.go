package main

import (
	"context"
	"encoding/json"
	"log"
	"math"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"ipo-finder/ipo"
)

func main() {
	if ua := os.Getenv("IPO_USER_AGENT"); ua != "" {
		ipo.UserAgent = ua
	}
	// "go run . export ..." writes data files once and exits (used by GitHub Actions).
	if len(os.Args) > 1 && os.Args[1] == "export" {
		if err := runExport(os.Args[2:]); err != nil {
			log.Fatal("export failed: ", err)
		}
		return
	}
	var src ipo.Source = ipo.LiveSource{}
	var fallback ipo.Source = ipo.DemoSource{}
	if os.Getenv("IPO_SOURCE") == "demo" {
		src, fallback = ipo.DemoSource{}, nil
	}
	interval, err := time.ParseDuration(envOr("IPO_REFRESH", "20m"))
	if err != nil || interval < 5*time.Minute {
		interval = 20 * time.Minute // be gentle with the source sites
	}
	store := ipo.NewStore(src, fallback, interval, envOr("IPO_HISTORY_FILE", "data/gmp_history.json"))
	store.Start(context.Background())

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		snap := store.Get()
		resp := map[string]any{"ok": true, "source": snap.Source, "demo": snap.Demo, "fetchedAt": snap.FetchedAt, "count": len(snap.IPOs)}
		if snap.Err != nil {
			resp["lastError"] = snap.Err.Error()
		}
		writeJSON(w, http.StatusOK, resp)
	})

	mux.HandleFunc("GET /api/ipos", func(w http.ResponseWriter, r *http.Request) {
		snap := store.Get()
		q := r.URL.Query()
		status, typ := q.Get("status"), q.Get("type")
		search := strings.ToLower(strings.TrimSpace(q.Get("q")))

		counts := map[string]int{}
		items := []ipo.IPO{}
		for _, p := range snap.IPOs {
			if typ != "" && typ != "all" && string(p.Type) != typ {
				continue
			}
			if search != "" && !strings.Contains(strings.ToLower(p.Name+" "+p.Sector+" "+p.Symbol), search) {
				continue
			}
			counts[string(p.Status)]++
			if status != "" && status != "all" && string(p.Status) != status {
				continue
			}
			items = append(items, p)
		}
		sortIPOs(items)
		writeJSON(w, http.StatusOK, map[string]any{
			"items": items, "counts": counts, "source": snap.Source, "demo": snap.Demo, "fetchedAt": snap.FetchedAt,
		})
	})

	mux.HandleFunc("GET /api/ipos/{id}", func(w http.ResponseWriter, r *http.Request) {
		p, snap, ok := store.One(r.Context(), r.PathValue("id"))
		if !ok {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "IPO not found"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"item": p, "demo": snap.Demo, "source": snap.Source, "fetchedAt": snap.FetchedAt})
	})

	// How well did GMP predict listing gains? Uses listed IPOs that have both a
	// listing-day GMP and an actual listing gain.
	mux.HandleFunc("GET /api/gmp-accuracy", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, accuracy(store.Get()))
	})

	mux.Handle("/api/", http.NotFoundHandler()) // unknown API paths stay JSON-free 404s
	mux.Handle("/", webHandler(envOr("WEB_DIR", "../frontend/dist"), envOr("WEB_DEV_URL", "http://localhost:5173")))

	addr := ":" + envOr("PORT", "8080")
	log.Printf("ipo-finder API on %s (source: %s)", addr, src.Name())
	log.Fatal(http.ListenAndServe(addr, logRequests(mux)))
}

// accuracy compares each listed IPO's listing-day GMP with its real listing gain.
func accuracy(snap ipo.Snapshot) map[string]any {
	type row struct {
		ID           string  `json:"id"`
		Name         string  `json:"name"`
		Type         string  `json:"type"`
		ListingDate  any     `json:"listingDate"`
		IssuePrice   float64 `json:"issuePrice"`
		GMP          float64 `json:"gmp"`
		PredictedPct float64 `json:"predictedPct"`
		ActualPct    float64 `json:"actualPct"`
		ErrorPct     float64 `json:"errorPct"`
	}
	rows := []row{}
	var absSum float64
	var dirHit, within5, over int
	for _, p := range snap.IPOs {
		if p.Status != ipo.StatusListed || p.ListingDayGMP == nil || p.ActualListingPct == nil || p.PriceHigh == 0 {
			continue
		}
		pred := math.Round(*p.ListingDayGMP/p.PriceHigh*10000) / 100
		act := *p.ActualListingPct
		e := math.Round((pred-act)*100) / 100
		rows = append(rows, row{p.ID, p.Name, string(p.Type), p.ListingDate, p.PriceHigh, *p.ListingDayGMP, pred, act, e})
		absSum += math.Abs(e)
		if (pred > 0) == (act > 0) || (pred == 0 && math.Abs(act) < 1) {
			dirHit++
		}
		if math.Abs(e) <= 5 {
			within5++
		}
		if e > 0 {
			over++
		}
	}
	sort.Slice(rows, func(i, j int) bool { return rows[i].Name < rows[j].Name })
	stats := map[string]any{"count": len(rows)}
	if n := float64(len(rows)); n > 0 {
		stats["meanAbsErrorPct"] = math.Round(absSum/n*100) / 100
		stats["directionCorrectPct"] = math.Round(float64(dirHit)/n*1000) / 10
		stats["within5PctPct"] = math.Round(float64(within5)/n*1000) / 10
		stats["overestimatedPct"] = math.Round(float64(over)/n*1000) / 10
	}
	return map[string]any{"rows": rows, "stats": stats, "demo": snap.Demo, "source": "InvestorGain listing-day GMP"}
}

// Open first (closing soonest), then upcoming (opening soonest), then closed, then listed (most recent).
func sortIPOs(items []ipo.IPO) {
	rank := map[ipo.Status]int{ipo.StatusOpen: 0, ipo.StatusUpcoming: 1, ipo.StatusClosed: 2, ipo.StatusListed: 3}
	sort.SliceStable(items, func(i, j int) bool {
		a, b := items[i], items[j]
		if rank[a.Status] != rank[b.Status] {
			return rank[a.Status] < rank[b.Status]
		}
		switch a.Status {
		case ipo.StatusOpen:
			return a.CloseDate.Before(b.CloseDate.Time)
		case ipo.StatusUpcoming:
			return a.OpenDate.Before(b.OpenDate.Time)
		default:
			return a.ListingDate.After(b.ListingDate.Time)
		}
	})
}

// webHandler serves the built React app with an SPA fallback (any unknown path
// gets index.html so /ipo/{id} survives reloads and back-navigation). With no
// build present, it redirects to the Vite dev server instead of a bare 404.
func webHandler(dir, devURL string) http.Handler {
	index := filepath.Join(dir, "index.html")
	files := http.FileServer(http.Dir(dir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := os.Stat(index); err != nil {
			http.Redirect(w, r, strings.TrimSuffix(devURL, "/")+r.URL.RequestURI(), http.StatusTemporaryRedirect)
			return
		}
		p := filepath.Join(dir, filepath.FromSlash(path.Clean("/"+r.URL.Path)))
		if fi, err := os.Stat(p); err == nil && !fi.IsDir() {
			files.ServeHTTP(w, r)
			return
		}
		w.Header().Set("Cache-Control", "no-cache")
		http.ServeFile(w, r, index)
	})
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func logRequests(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		h.ServeHTTP(w, r)
		log.Printf("%s %s %s", r.Method, r.URL.RequestURI(), time.Since(start).Round(time.Microsecond))
	})
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

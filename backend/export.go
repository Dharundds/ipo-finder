package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	"ipo-finder/ipo"
)

// Fewer IPOs than this means a source page changed or blocked us. Failing is
// better than publishing a nearly empty site: the last good copy stays online.
const minIPOs = 5

// runExport collects live data once and writes it as plain JSON files:
//
//	<out>/ipos.json          the full list
//	<out>/ipo/<id>.json      one file per IPO, with details and GMP history
//	<out>/gmp-accuracy.json  the GMP accuracy page
//
// <state> is what must survive between runs: GMP history and fetched details.
func runExport(args []string) error {
	fs := flag.NewFlagSet("export", flag.ContinueOnError)
	out := fs.String("out", "../frontend/public/data", "where to write the site's data files")
	state := fs.String("state", "data", "where GMP history and the details cache are kept")
	maxDetails := fs.Int("max-details", 12, "most IPO detail pages to fetch in one run")
	if err := fs.Parse(args); err != nil {
		return err
	}

	// LoadHistory ignores a broken file, which would then be overwritten. Stop instead.
	historyPath := filepath.Join(*state, "gmp_history.json")
	if b, err := os.ReadFile(historyPath); err == nil && !json.Valid(b) {
		return fmt.Errorf("%s is not valid JSON; fix or delete it", historyPath)
	}

	// No demo fallback: never publish made-up numbers.
	store := ipo.NewStore(ipo.LiveSource{}, nil, time.Hour, historyPath)
	if err := store.LoadDetails(filepath.Join(*state, "details.json")); err != nil {
		return err
	}
	ctx := context.Background()
	if err := store.RefreshOnce(ctx); err != nil {
		return err
	}
	items := store.Get().IPOs
	if len(items) < minIPOs {
		return errors.New("too few IPOs found; a source page may have changed")
	}
	sortIPOs(items)
	store.FillDetails(ctx, items, *maxDetails, 2*time.Second)
	if err := store.SaveDetails(filepath.Join(*state, "details.json")); err != nil {
		return err
	}

	return writeSite(*out, store)
}

func writeSite(out string, store *ipo.Store) error {
	if err := os.MkdirAll(filepath.Join(out, "ipo"), 0o755); err != nil {
		return err
	}
	snap := store.Get()
	sortIPOs(snap.IPOs)
	counts := map[string]int{}
	for _, p := range snap.IPOs {
		counts[string(p.Status)]++
	}
	if err := writeFile(filepath.Join(out, "ipos.json"), map[string]any{
		"items": snap.IPOs, "counts": counts, "source": snap.Source, "demo": snap.Demo, "fetchedAt": snap.FetchedAt,
	}); err != nil {
		return err
	}
	if err := writeFile(filepath.Join(out, "gmp-accuracy.json"), accuracy(snap)); err != nil {
		return err
	}
	for _, p := range snap.IPOs {
		p.GMPHistory = store.HistoryFor(p)
		if err := writeFile(filepath.Join(out, "ipo", p.ID+".json"), map[string]any{
			"item": p, "demo": snap.Demo, "source": snap.Source, "fetchedAt": snap.FetchedAt,
		}); err != nil {
			return err
		}
	}
	log.Printf("wrote %d IPOs to %s", len(snap.IPOs), out)
	return nil
}

func writeFile(path string, v any) error {
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return os.WriteFile(path, b, 0o644)
}

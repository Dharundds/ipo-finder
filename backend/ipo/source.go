package ipo

import (
	"context"
	"encoding/json"
	"log"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"
)

// Source provides raw IPO records. Status and derived fields are computed by the Store.
type Source interface {
	Name() string
	Fetch(ctx context.Context) ([]IPO, error)
}

// Detailer is implemented by sources that can enrich one IPO on demand.
type Detailer interface {
	Detail(ctx context.Context, p IPO) (Detail, error)
}

// Store refreshes the source in the background, so API requests never wait on
// a website. If the live source fails before it has ever succeeded, it serves
// demo data (clearly flagged) instead.
type Store struct {
	src      Source
	fallback Source
	interval time.Duration

	mu        sync.RWMutex
	items     []IPO
	srcName   string
	fetchedAt time.Time
	lastErr   error

	history *History

	detailMu sync.Mutex // one detail fetch at a time
	details  map[string]cachedDetail
}

type cachedDetail struct {
	d  Detail
	at time.Time
}

// savedDetail is cachedDetail as written to disk.
type savedDetail struct {
	Detail Detail    `json:"detail"`
	At     time.Time `json:"at"`
}

const listedDetailTTL = 14 * 24 * time.Hour // a listed IPO's details rarely change

// LoadDetails restores details saved by SaveDetails. A missing file is fine.
func (s *Store) LoadDetails(path string) error {
	b, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return err
	}
	saved := map[string]savedDetail{}
	if err := json.Unmarshal(b, &saved); err != nil {
		return err
	}
	s.detailMu.Lock()
	defer s.detailMu.Unlock()
	for id, d := range saved {
		s.details[id] = cachedDetail{d.Detail, d.At}
	}
	return nil
}

// SaveDetails writes the details of the IPOs we still list.
func (s *Store) SaveDetails(path string) error {
	snap := s.Get()
	s.detailMu.Lock()
	saved := map[string]savedDetail{}
	for _, p := range snap.IPOs {
		if c, ok := s.details[p.ID]; ok {
			saved[p.ID] = savedDetail{c.d, c.at}
		}
	}
	s.detailMu.Unlock()
	b, err := json.MarshalIndent(saved, "", " ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, b, 0o644)
}

// FillDetails fetches missing or expired detail pages for items, in order: at
// most max pages with a pause between them, so one run never hammers the site.
func (s *Store) FillDetails(ctx context.Context, items []IPO, max int, pause time.Duration) {
	det, ok := s.src.(Detailer)
	if !ok {
		return
	}
	tried, failedInARow := 0, 0
	for _, p := range items {
		if tried >= max || failedInARow >= 3 {
			return
		}
		ttl := detailTTL
		if p.Status == StatusListed {
			ttl = listedDetailTTL
		}
		s.detailMu.Lock()
		c, cached := s.details[p.ID]
		s.detailMu.Unlock()
		if p.DetailURL == "" || (cached && time.Since(c.at) < ttl) {
			continue
		}
		if tried > 0 {
			time.Sleep(pause)
		}
		tried++
		dctx, cancel := context.WithTimeout(ctx, 20*time.Second)
		d, err := det.Detail(dctx, p)
		cancel()
		if err != nil {
			failedInARow++
			log.Printf("detail %s: %v", p.ID, err)
			continue
		}
		failedInARow = 0
		s.detailMu.Lock()
		s.details[p.ID] = cachedDetail{d, time.Now()}
		s.detailMu.Unlock()
	}
}

// HistoryFor returns the GMP trend points for one IPO.
func (s *Store) HistoryFor(p IPO) []GMPPoint { return s.history.For(p) }

const detailTTL = 24 * time.Hour

func NewStore(src, fallback Source, interval time.Duration, historyPath string) *Store {
	return &Store{src: src, fallback: fallback, interval: interval, history: LoadHistory(historyPath), details: map[string]cachedDetail{}}
}

// Start loads data once (blocking, so the first request has something) and then
// keeps refreshing until ctx is cancelled.
func (s *Store) Start(ctx context.Context) {
	s.refresh(ctx)
	go func() {
		t := time.NewTicker(s.interval)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				s.refresh(ctx)
			}
		}
	}()
}

// RefreshOnce fetches the source a single time and reports any failure.
func (s *Store) RefreshOnce(ctx context.Context) error {
	s.refresh(ctx)
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.lastErr
}

func (s *Store) refresh(parent context.Context) {
	ctx, cancel := context.WithTimeout(parent, 45*time.Second)
	defer cancel()
	items, err := s.src.Fetch(ctx)
	if err == nil && len(items) == 0 {
		err = errEmpty
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastErr = err
	switch {
	case err == nil:
		s.items, s.srcName, s.fetchedAt = items, s.src.Name(), time.Now()
		s.history.Record(items, time.Now())
		log.Printf("refreshed %d IPOs from %s", len(items), s.src.Name())
	case s.items == nil && s.fallback != nil:
		log.Printf("source %s failed (%v); serving %s data", s.src.Name(), err, s.fallback.Name())
		if fb, ferr := s.fallback.Fetch(ctx); ferr == nil {
			s.items, s.srcName, s.fetchedAt = fb, s.fallback.Name(), time.Now()
		}
	default:
		log.Printf("source %s failed (%v); keeping data from %s", s.src.Name(), err, s.fetchedAt.Format(time.Kitchen))
	}
}

type errString string

func (e errString) Error() string { return string(e) }

const errEmpty = errString("source returned no IPOs")

type Snapshot struct {
	IPOs      []IPO
	Source    string
	FetchedAt time.Time
	Err       error
	Demo      bool
}

func (s *Store) Get() Snapshot {
	s.mu.RLock()
	defer s.mu.RUnlock()
	now := time.Now()
	out := make([]IPO, len(s.items))
	for i, p := range s.items {
		s.detailMu.Lock()
		if c, ok := s.details[p.ID]; ok {
			c.d.Apply(&p)
		}
		s.detailMu.Unlock()
		p.Finalize(now)
		out[i] = p
	}
	return Snapshot{IPOs: out, Source: s.srcName, FetchedAt: s.fetchedAt, Err: s.lastErr, Demo: s.srcName == DemoSourceName}
}

// Get one IPO, fetching its detail page first if the source supports it and
// it isn't cached. GMP history is attached here (list responses skip it).
func (s *Store) One(ctx context.Context, id string) (IPO, Snapshot, bool) {
	snap := s.Get()
	var p IPO
	found := false
	for _, x := range snap.IPOs {
		if x.ID == id {
			p, found = x, true
			break
		}
	}
	if !found {
		return IPO{}, snap, false
	}
	if det, ok := s.src.(Detailer); ok && !snap.Demo && p.DetailURL != "" {
		s.detailMu.Lock()
		c, cached := s.details[id]
		if !cached || time.Since(c.at) > detailTTL {
			dctx, cancel := context.WithTimeout(ctx, 20*time.Second)
			d, err := det.Detail(dctx, p)
			cancel()
			if err != nil {
				log.Printf("detail %s: %v", id, err)
			} else {
				c = cachedDetail{d, time.Now()}
				s.details[id] = c
			}
		}
		s.detailMu.Unlock()
		c.d.Apply(&p)
		p.Finalize(time.Now())
	}
	p.GMPHistory = s.history.For(p)
	return p, snap, true
}

// ---- GMP history ----

// History keeps one GMP reading per IPO per source per day (the latest that
// day), persisted to a JSON file so the chart survives restarts.
type History struct {
	mu   sync.Mutex
	path string
	data map[string][]GMPPoint // id -> points
}

func LoadHistory(path string) *History {
	h := &History{path: path, data: map[string][]GMPPoint{}}
	if path == "" {
		return h
	}
	if b, err := os.ReadFile(path); err == nil {
		_ = json.Unmarshal(b, &h.data)
	}
	return h
}

func (h *History) Record(items []IPO, now time.Time) {
	h.mu.Lock()
	defer h.mu.Unlock()
	day := now.In(IST).Format("2006-01-02")
	for _, p := range items {
		pts := h.data[p.ID]
		for _, q := range p.GMPQuotes {
			if q.GMP == nil {
				continue
			}
			pt := GMPPoint{Date: day, GMP: *q.GMP, Source: q.Source}
			replaced := false
			for i := range pts {
				if pts[i].Date == day && pts[i].Source == q.Source && pts[i].Label == "" {
					pts[i], replaced = pt, true
				}
			}
			if !replaced {
				pts = append(pts, pt)
			}
		}
		if len(pts) > 0 {
			h.data[p.ID] = pts
		}
	}
	h.save()
}

func (h *History) save() {
	if h.path == "" {
		return
	}
	b, err := json.Marshal(h.data)
	if err != nil {
		return
	}
	_ = os.MkdirAll(filepath.Dir(h.path), 0o755)
	tmp := h.path + ".tmp"
	if os.WriteFile(tmp, b, 0o644) == nil {
		_ = os.Rename(tmp, h.path)
	}
}

// For merges recorded snapshots with the open/close/listing-day points the
// source itself publishes, sorted by date.
func (h *History) For(p IPO) []GMPPoint {
	h.mu.Lock()
	pts := append([]GMPPoint(nil), h.data[p.ID]...)
	h.mu.Unlock()
	pts = append(pts, p.GMPHistory...)
	sort.SliceStable(pts, func(i, j int) bool { return pts[i].Date < pts[j].Date })
	return pts
}

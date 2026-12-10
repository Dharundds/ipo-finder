package ipo

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"
)

// Fixtures in testdata/ are trimmed rows saved from the real pages on 2026-12-09.
var fixtureNow = time.Date(2026, 12, 9, 13, 0, 0, 0, IST)

func open(t *testing.T, name string) *os.File {
	t.Helper()
	f, err := os.Open("testdata/" + name)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { f.Close() })
	return f
}

func byName(items []IPO, name string) *IPO {
	for i := range items {
		if items[i].Name == name {
			return &items[i]
		}
	}
	return nil
}

func TestParseInvestorGain(t *testing.T) {
	items, err := parseInvestorGain(open(t, "investorgain.html"), fixtureNow)
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 7 {
		t.Fatalf("want 7 rows, got %d", len(items))
	}

	// "₹--" is "no GMP", not zero.
	if s := byName(items, "Svatantra Microfin"); s == nil || s.GMPQuotes[0].GMP != nil {
		t.Errorf("Svatantra: want nil GMP, got %+v", s)
	}

	a := byName(items, "Atomberg Technologies")
	if a.PriceHigh != 127 || a.LotSize != 118 || a.IssueSizeCr != 1329.57 || *a.GMPQuotes[0].GMP != 25.5 {
		t.Errorf("Atomberg parsed wrong: %+v", a)
	}
	if a.OpenDate.Format("2006-01-02") != "2026-12-11" || a.ListingDate.Format("2006-01-02") != "2026-12-18" {
		t.Errorf("Atomberg dates: open %v listing %v", a.OpenDate, a.ListingDate)
	}

	c := byName(items, "Cloud Interiors")
	if c.Type != SME || c.Exchanges[0] != "BSE SME" || c.Subscription == nil || c.Subscription.Total != 6.31 || c.LotSize != 2000 {
		t.Errorf("Cloud Interiors parsed wrong: %+v", c)
	}
	if len(c.GMPHistory) != 2 || c.GMPHistory[1].GMP != 5 || c.GMPHistory[1].Label != "Close day" {
		t.Errorf("Cloud Interiors history: %+v", c.GMPHistory)
	}

	e := byName(items, "Encube Ethicals")
	if !e.AllotmentOut || !strings.Contains(e.AllotmentURL, "mufg") {
		t.Errorf("Encube allotment: out=%v url=%q", e.AllotmentOut, e.AllotmentURL)
	}

	m := byName(items, "Monomark Engineering")
	if m.ListingPct == nil || *m.ListingPct != 18.46 || m.ListingDayGMP == nil || *m.ListingDayGMP != 12.75 {
		t.Errorf("Monomark listing: pct=%v gmp=%v", m.ListingPct, m.ListingDayGMP)
	}
}

func TestMergeIPOWatch(t *testing.T) {
	base, _ := parseInvestorGain(open(t, "investorgain.html"), fixtureNow)
	rows, listed, err := parseIPOWatch(open(t, "ipowatch.html"), fixtureNow)
	if err != nil {
		t.Fatal(err)
	}
	if len(rows) != 4 || len(listed) != 1 {
		t.Fatalf("ipowatch rows=%d listed=%d", len(rows), len(listed))
	}
	merged := Merge(base, rows, listed)

	// Different spelling on each site ("Forging" / "Forgings"), different GMPs.
	g := byName(merged, "Gujarat Victory Forging")
	if g == nil || len(g.GMPQuotes) != 2 {
		t.Fatalf("Gujarat Victory not merged: %+v", g)
	}
	g.Finalize(fixtureNow)
	if g.GMPSummary.Min != 1 || g.GMPSummary.Max != 5 || g.GMPSummary.Spread != 4 || g.PriceLow != 142 {
		t.Errorf("Gujarat Victory summary %+v priceLow %v", g.GMPSummary, g.PriceLow)
	}

	if tmc := byName(merged, "Tmc Transformers (India)"); tmc == nil || len(tmc.GMPQuotes) != 2 {
		t.Errorf("Tmc Transformers (India) should merge with Tmc Transformers")
	}

	// Travelstack is only on IPOWatch in the fixture: kept on its own, GMP ₹0 (real zero).
	ts := byName(merged, "Travelstack Tech")
	if ts == nil || len(ts.GMPQuotes) != 1 || ts.GMPQuotes[0].GMP == nil || *ts.GMPQuotes[0].GMP != 0 {
		t.Errorf("Travelstack: %+v", ts)
	}

	m := byName(merged, "Monomark Engineering")
	if m.ListingPrice == nil || *m.ListingPrice != 77 {
		t.Errorf("Monomark listing price: %v", m.ListingPrice)
	}
	if len(merged) != 8 {
		t.Errorf("want 8 IPOs after merge, got %d", len(merged))
	}
}

// IPOs past the first page of IPOWatch's table only exist as embedded JSON.
func TestIPOWatchEmbedded(t *testing.T) {
	body := `x[{\"id\":1,\"ipoName\":\"Tapes \\u0026 Co \",\"ipo_slug\":\"tapes-ipo-details\",\"ipoGmp\":\"₹35\",\"priceBand\":\"₹120 - ₹127\",\"estListing\":\"₹162 (27.56%)\",\"IPODate\":\"11 Dec - 15 Dec\",\"Type\":\"Mainboard\",\"Status\":\"Upcoming\",\"LastUpdated\":\"10 Dec, 17:04\"}]`
	rows := parseIPOWatchEmbedded(body, fixtureNow)
	if len(rows) != 1 {
		t.Fatalf("got %d rows", len(rows))
	}
	w := rows[0]
	if w.Name != "Tapes & Co" || w.GMP == nil || *w.GMP != 35 || w.PriceLow != 120 || w.PriceHigh != 127 || w.Open.Day() != 11 ||
		w.DetailURL != "https://ipowatch.in/tapes-ipo-details/" {
		t.Errorf("%+v", w)
	}
}

func TestNamesMatch(t *testing.T) {
	yes := [][2]string{{"OYO", "Oravel Stays (Oyo)"}, {"Tmc Transformers (India)", "Tmc Transformers"}, {"Gujarat Victory Forging", "Gujarat Victory Forgings"}, {"A J Packaging", "A J Packaging Ltd"}}
	no := [][2]string{{"Cloud Interiors", "Cloud Kitchens"}, {"Shree Balajee Tapes & Packaging", "A J Packaging"}, {"OYO", "OYO Hotels Ltd"}}
	for _, p := range yes {
		if !namesMatch(p[0], p[1]) {
			t.Errorf("%q vs %q should match", p[0], p[1])
		}
	}
	for _, p := range no {
		if namesMatch(p[0], p[1]) {
			t.Errorf("%q vs %q should not match", p[0], p[1])
		}
	}
}

func TestParseDetail(t *testing.T) {
	b, _ := os.ReadFile("testdata/ipowatch_detail_sme.html")
	d := parseIPOWatchDetail(string(b))
	if d.Registrar != "Bigshare Services Pvt Ltd" || d.MinLots != 2 || d.MaxRetailLots != 2 || len(d.LeadManagers) != 1 {
		t.Errorf("detail: %+v", d)
	}
	if len(d.Financials) == 0 {
		t.Errorf("no financials parsed")
	}
	links := AllotmentLinks(d.Registrar, "")
	if links[0].Name != "Bigshare Services" || len(links) != 3 {
		t.Errorf("allotment links: %+v", links)
	}
}

func TestYearInference(t *testing.T) {
	cases := []struct {
		now, in, want string
	}{
		{"2026-12-09", "5-Jan", "2027-01-05"},
		{"2026-12-09", "27-Nov", "2026-11-27"},
		{"2027-01-03", "28-Dec", "2026-12-28"},
		{"2026-12-09", "09 Dec 2026", "2026-12-09"},
	}
	for _, c := range cases {
		now, _ := time.ParseInLocation("2006-01-02", c.now, IST)
		d, ok := parseDayMonth(c.in, now)
		if !ok || d.Format("2006-01-02") != c.want {
			t.Errorf("%s on %s: got %v want %s", c.in, c.now, d, c.want)
		}
	}
}

func TestDemoCoversEveryStatus(t *testing.T) {
	for _, day := range []string{"2026-12-09", "2026-12-12", "2026-12-14"} {
		now, _ := time.ParseInLocation("2006-01-02 15:04", day+" 12:00", IST)
		items, _ := DemoSource{Now: func() time.Time { return now }}.Fetch(context.Background())
		seen := map[Status]int{}
		for _, p := range items {
			p.Finalize(now)
			seen[p.Status]++
		}
		for _, s := range []Status{StatusUpcoming, StatusOpen, StatusClosed, StatusListed} {
			if seen[s] == 0 {
				t.Errorf("%s: no %s IPOs (%v)", day, s, seen)
			}
		}
	}
}

package ipo

import (
	"context"
	"log"
	"math"
	"regexp"
	"strings"
	"time"
)

// LiveSource combines two public sites:
//   - InvestorGain's live GMP report is the base list (dates, price, lot, size,
//     total subscription, GMP, allotment flag, listing %).
//   - IPOWatch adds a second GMP quote, the full price band, exact listing
//     prices and, on demand, a per-IPO detail page (registrar, lots, financials).
//
// Both sites' robots.txt allow general crawlers on these pages (checked
// 2026-12-09). Check their terms of use before running this publicly.
type LiveSource struct{}

func (LiveSource) Name() string { return "live" }

func (LiveSource) Fetch(ctx context.Context) ([]IPO, error) {
	now := time.Now()
	base, err := fetchInvestorGain(ctx, now)
	if err != nil {
		return nil, err
	}
	rows, listed, werr := fetchIPOWatch(ctx, now)
	if werr != nil {
		log.Printf("ipowatch: %v (continuing with one GMP source)", werr)
	}
	return Merge(base, rows, listed), nil
}

// Merge attaches IPOWatch rows to InvestorGain IPOs. A pair only merges when
// the names match AND the upper price or the open date agrees, so a near-miss
// name can never put another company's GMP on an IPO. Unmatched IPOWatch rows
// are kept as their own entries with only IPOWatch data.
func Merge(base []IPO, rows []watchRow, listed []watchListing) []IPO {
	used := make([]bool, len(base))
	for _, w := range rows {
		idx := -1
		for i := range base {
			if !used[i] && sameIPO(base[i].Name, base[i].PriceHigh, base[i].OpenDate, w.Name, w.PriceHigh, w.Open) {
				idx = i
				break
			}
		}
		q := GMPQuote{Source: "IPOWatch", URL: ipoWatchGMP, GMP: w.GMP, UpdatedAt: w.Updated}
		if idx < 0 {
			base = append(base, fromWatchRow(w, q))
			used = append(used, true)
			continue
		}
		used[idx] = true
		p := &base[idx]
		p.GMPQuotes = append(p.GMPQuotes, q)
		if w.PriceLow > 0 && w.PriceHigh == p.PriceHigh {
			p.PriceLow = w.PriceLow
		}
		if p.PriceHigh == 0 && w.PriceHigh > 0 {
			p.PriceLow, p.PriceHigh = w.PriceLow, w.PriceHigh
		}
		p.DetailURL = w.DetailURL
		p.SourceLinks = append(p.SourceLinks, Link{Name: "IPOWatch", URL: w.DetailURL})
	}
	for _, l := range listed {
		for i := range base {
			p := &base[i]
			if p.ListingPrice == nil && namesMatch(p.Name, l.Name) && math.Abs(p.PriceHigh-l.IssuePrice) < 0.51 {
				lp := l.ListPrice
				p.ListingPrice = &lp
				break
			}
		}
	}
	return base
}

func fromWatchRow(w watchRow, q GMPQuote) IPO {
	p := IPO{ID: slug(w.Name), Name: w.Name, Symbol: symbol(w.Name), Source: "live", Type: Mainboard, MinLots: 1,
		Exchanges: []string{"NSE", "BSE"}, PriceLow: w.PriceLow, PriceHigh: w.PriceHigh, OpenDate: w.Open, CloseDate: w.Close,
		GMPQuotes: []GMPQuote{q}, DetailURL: w.DetailURL, SourceLinks: []Link{{Name: "IPOWatch", URL: w.DetailURL}}}
	t := strings.ToUpper(w.Type)
	if strings.Contains(t, "SME") || strings.Contains(t, "EMERGE") {
		p.Type, p.MinLots, p.Exchanges = SME, 2, []string{w.Type}
	}
	if !w.Close.IsZero() {
		p.AllotmentDate = NewDate(AddBusinessDays(w.Close.Time, 1))
		p.RefundDate = NewDate(AddBusinessDays(w.Close.Time, 2))
		p.DematDate = p.RefundDate
		p.ListingDate = NewDate(AddBusinessDays(w.Close.Time, 3))
	}
	return p
}

func sameIPO(nameA string, priceA float64, openA Date, nameB string, priceB float64, openB Date) bool {
	if !namesMatch(nameA, nameB) {
		return false
	}
	if priceA > 0 && priceB > 0 && math.Abs(priceA-priceB) < 0.51 {
		return true
	}
	return !openA.IsZero() && !openB.IsZero() && openA.Equal(openB.Time)
}

var (
	parenRe  = regexp.MustCompile(`\([^)]*\)`)
	nonAlnum = regexp.MustCompile(`[^a-z0-9]+`)
	stopWord = map[string]bool{"ltd": true, "limited": true, "ipo": true, "the": true, "and": true, "india": true, "pvt": true, "private": true}
)

func nameTokens(s string) []string {
	s = parenRe.ReplaceAllString(strings.ToLower(s), " ")
	s = strings.ReplaceAll(s, "&", " ")
	var out []string
	for _, t := range strings.Fields(nonAlnum.ReplaceAllString(s, " ")) {
		if stopWord[t] {
			continue
		}
		if len(t) > 3 && strings.HasSuffix(t, "s") {
			t = strings.TrimSuffix(t, "s")
		}
		out = append(out, t)
	}
	return out
}

// namesMatch: identical after normalising, or one name's tokens are all in the other's
// (e.g. "Tmc Transformers (India)" vs "Tmc Transformers").
func namesMatch(a, b string) bool {
	// A bracketed name is often the brand: "Oravel Stays (Oyo)" vs "OYO".
	if isAlias(a, b) || isAlias(b, a) {
		return true
	}
	ta, tb := nameTokens(a), nameTokens(b)
	if len(ta) == 0 || len(tb) == 0 {
		return false
	}
	if strings.Join(ta, " ") == strings.Join(tb, " ") {
		return true
	}
	small, big := ta, tb
	if len(small) > len(big) {
		small, big = big, small
	}
	if len(small) < 2 {
		return false
	}
	set := map[string]bool{}
	for _, t := range big {
		set[t] = true
	}
	for _, t := range small {
		if !set[t] {
			return false
		}
	}
	return true
}

// isAlias reports whether short is exactly the bracketed part of long.
func isAlias(long, short string) bool {
	m := parenRe.FindString(long)
	if m == "" {
		return false
	}
	alias := strings.Join(nameTokens(strings.Trim(m, "()")), " ")
	return alias != "" && alias == strings.Join(nameTokens(short), " ")
}

// Detail fetches the IPOWatch detail page for an IPO.
func (LiveSource) Detail(ctx context.Context, p IPO) (Detail, error) {
	if p.DetailURL == "" {
		return Detail{}, nil
	}
	body, err := fetchText(ctx, p.DetailURL)
	if err != nil {
		return Detail{}, err
	}
	return parseIPOWatchDetail(body), nil
}

func (d Detail) Apply(p *IPO) {
	if d.Registrar != "" {
		p.Registrar = d.Registrar
	}
	if len(d.LeadManagers) > 0 {
		p.LeadManagers = d.LeadManagers
	}
	if d.FaceValue > 0 {
		p.FaceValue = d.FaceValue
	}
	if d.MinLots > 0 {
		p.MinLots = d.MinLots
	}
	if d.FreshCr != nil {
		p.FreshIssueCr = *d.FreshCr
	}
	if d.OFS != nil {
		p.OFSCr = *d.OFS
	}
	if d.RetailPct > 0 {
		r := d.RetailPct
		switch {
		case p.Type == SME:
			p.Reservation = Reservation{Retail: r}
		case r == 35:
			p.Reservation = Reservation{QIB: 50, NII: 15, Retail: 35}
		case r == 10:
			p.Reservation = Reservation{QIB: 75, NII: 15, Retail: 10}
		default:
			p.Reservation = Reservation{Retail: r}
		}
	}
	if len(d.Financials) > 0 {
		p.Financials = d.Financials
	}
	p.DetailLoaded = true
	p.detailMaxRetailLots = d.MaxRetailLots
}

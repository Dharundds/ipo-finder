package ipo

import (
	"context"
	"fmt"
	"strings"
	"time"
)

const DemoSourceName = "demo"

// DemoSource returns fictional IPOs whose dates are placed relative to today,
// so every tab (upcoming / open / closed / listed) always has something in it.
// All company names, numbers and GMPs here are made up.
type DemoSource struct{ Now func() time.Time }

func (DemoSource) Name() string { return DemoSourceName }

type seed struct {
	name, sector, about string
	typ                 Type
	openOffset          int // business days from today
	days                int // bidding days
	low, high           float64
	lot, minLots        int
	sizeCr, freshPct    float64
	sub                 *Subscription
	gmp                 *float64
	listing             *float64
	registrar           string
	leads               []string
	rev                 [3]float64
	pat                 [3]float64
}

func f(v float64) *float64 { return &v }

func sub(q, n, r, t float64) *Subscription {
	return &Subscription{QIB: f(q), NII: f(n), Retail: f(r), Total: t}
}

var demoSeeds = []seed{
	// Open now
	{"Aranya Solar Grid Ltd", "Renewable Energy", "Builds and operates utility-scale solar parks and battery storage across Rajasthan and Gujarat.",
		Mainboard, -1, 3, 312, 328, 45, 1, 1260, 0.7, sub(4.2, 11.8, 6.4, 6.9), f(64), nil, "Lotus Registry Services", []string{"Meridian Capital", "Kestrel Securities"}, [3]float64{812, 1044, 1390}, [3]float64{61, 92, 141}},
	{"Velora Foods Ltd", "FMCG", "Packaged regional snacks and ready-to-cook mixes sold through 1.2 lakh retail outlets.",
		Mainboard, 0, 3, 188, 198, 75, 1, 540, 0.4, sub(0.3, 1.1, 2.6, 1.4), f(12), nil, "Northstar Registrars", []string{"Harbor Lane Advisors"}, [3]float64{402, 455, 520}, [3]float64{22, 28, 37}},
	{"Kshitij Precision Tools Ltd", "Engineering", "CNC tooling and fixtures for auto and aerospace suppliers.",
		SME, -2, 3, 96, 101, 1200, 2, 38.4, 1, sub(18.4, 72.5, 41.0, 44.3), f(38), nil, "Lotus Registry Services", []string{"Banyan Corporate Advisors"}, [3]float64{41, 52, 67}, [3]float64{3.1, 4.6, 7.2}},

	// Upcoming
	{"Nimbus Cloudworks Ltd", "IT Services", "Managed cloud and cybersecurity services for mid-size Indian enterprises.",
		Mainboard, 3, 3, 0, 0, 0, 1, 2100, 0.5, nil, nil, nil, "Northstar Registrars", []string{"Meridian Capital", "Orion Equity Partners", "Kestrel Securities"}, [3]float64{1520, 1880, 2310}, [3]float64{118, 164, 219}},
	{"Saptagiri Hospitals Ltd", "Healthcare", "Chain of 14 multi-speciality hospitals in South India.",
		Mainboard, 5, 3, 640, 674, 22, 1, 1840, 0.3, nil, f(55), nil, "Lotus Registry Services", []string{"Orion Equity Partners"}, [3]float64{960, 1120, 1305}, [3]float64{88, 104, 131}},
	{"Tarang Logistics Ltd", "Logistics", "Cold-chain warehousing and last-mile delivery for pharma and dairy.",
		SME, 2, 3, 52, 55, 2000, 2, 24.2, 0.8, nil, f(9), nil, "Banyan Share Services", []string{"Banyan Corporate Advisors"}, [3]float64{28, 34, 46}, [3]float64{1.2, 2.0, 3.4}},
	{"Hiranya Finance Ltd", "NBFC", "Gold and MSME loans with 310 branches in tier-2 and tier-3 towns.",
		Mainboard, 8, 3, 0, 0, 0, 1, 980, 1, nil, nil, nil, "Northstar Registrars", []string{"Harbor Lane Advisors", "Kestrel Securities"}, [3]float64{610, 742, 905}, [3]float64{96, 121, 158}},

	// Closed, awaiting listing
	{"Indus Wiring Systems Ltd", "Auto Components", "Wiring harnesses for two-wheeler and EV makers.",
		Mainboard, -4, 3, 410, 432, 34, 1, 1525, 0.55, sub(88.3, 61.9, 19.2, 52.7), f(118), nil, "Lotus Registry Services", []string{"Meridian Capital"}, [3]float64{1210, 1460, 1795}, [3]float64{74, 102, 138}},
	{"Mrida Agro Organics Ltd", "Agriculture", "Organic fertilisers and bio-pesticides.",
		SME, -5, 3, 70, 74, 1600, 2, 19.8, 1, sub(6.2, 14.0, 9.8, 9.6), f(4), nil, "Banyan Share Services", []string{"Banyan Corporate Advisors"}, [3]float64{22, 27, 31}, [3]float64{1.1, 1.5, 2.0}},

	// Listed
	{"Pratham Payments Ltd", "Fintech", "Payment gateway and merchant lending platform.",
		Mainboard, -12, 3, 520, 548, 27, 1, 3200, 0.45, sub(142.6, 88.1, 22.4, 96.3), nil, f(712), "Northstar Registrars", []string{"Orion Equity Partners", "Meridian Capital"}, [3]float64{1420, 1960, 2580}, [3]float64{-42, 38, 155}},
	{"Godavari Cement Ltd", "Cement", "Integrated cement plants in Andhra Pradesh and Telangana.",
		Mainboard, -18, 3, 230, 242, 61, 1, 1150, 0.6, sub(3.1, 1.8, 1.2, 2.0), nil, f(229.5), "Lotus Registry Services", []string{"Harbor Lane Advisors"}, [3]float64{1820, 1915, 2040}, [3]float64{140, 128, 151}},
	{"Zenith Edutech Ltd", "Education", "K-12 learning apps and school ERP software.",
		SME, -15, 3, 118, 124, 1000, 2, 32.6, 1, sub(210.4, 540.2, 302.7, 330.5), nil, f(235.6), "Banyan Share Services", []string{"Banyan Corporate Advisors"}, [3]float64{18, 26, 39}, [3]float64{2.2, 4.0, 6.9}},
	{"Shakti Defence Systems Ltd", "Defence", "Radar subsystems and ruggedised electronics.",
		Mainboard, -25, 3, 285, 300, 50, 1, 860, 1, sub(176.0, 312.4, 64.8, 151.2), nil, f(441), "Northstar Registrars", []string{"Kestrel Securities"}, [3]float64{388, 514, 702}, [3]float64{41, 66, 98}},
}

func (d DemoSource) Fetch(ctx context.Context) ([]IPO, error) {
	now := time.Now()
	if d.Now != nil {
		now = d.Now()
	}
	today := NewDate(now).Time
	// Anchor on a weekday so offsets stay sensible on weekends.
	for today.Weekday() == time.Saturday || today.Weekday() == time.Sunday {
		today = today.AddDate(0, 0, 1)
	}
	updated := now.In(IST).Format("02 Jan 2006, 15:04 IST")

	out := make([]IPO, 0, len(demoSeeds))
	for _, s := range demoSeeds {
		open := AddBusinessDays(today, s.openOffset)
		if s.openOffset == 0 {
			open = today
		}
		close := AddBusinessDays(open, s.days-1)
		p := IPO{
			ID:            slug(s.name),
			Name:          s.name,
			Symbol:        symbol(s.name),
			Sector:        s.sector,
			About:         s.about,
			Type:          s.typ,
			PriceLow:      s.low,
			PriceHigh:     s.high,
			FaceValue:     10,
			LotSize:       s.lot,
			MinLots:       s.minLots,
			IssueSizeCr:   s.sizeCr,
			FreshIssueCr:  round2(s.sizeCr * s.freshPct),
			OFSCr:         round2(s.sizeCr * (1 - s.freshPct)),
			OpenDate:      NewDate(open),
			CloseDate:     NewDate(close),
			AllotmentDate: NewDate(AddBusinessDays(close, 1)),
			RefundDate:    NewDate(AddBusinessDays(close, 2)),
			DematDate:     NewDate(AddBusinessDays(close, 2)),
			ListingDate:   NewDate(AddBusinessDays(close, 3)),
			ListingPrice:  s.listing,
			Registrar:     s.registrar,
			LeadManagers:  s.leads,
			Source:        DemoSourceName,
		}
		if s.typ == SME {
			p.Exchanges = []string{"NSE Emerge"}
			p.Reservation = Reservation{QIB: 20, NII: 30, Retail: 50}
		} else {
			p.Exchanges = []string{"NSE", "BSE"}
			p.Reservation = Reservation{QIB: 50, NII: 15, Retail: 35}
		}
		if s.gmp != nil {
			p.GMPQuotes = []GMPQuote{{Source: "Demo", GMP: s.gmp, UpdatedAt: updated}}
		}
		p.DetailLoaded = true
		if s.sub != nil {
			c := *s.sub
			c.UpdatedAt = updated
			p.Subscription = &c
		}
		years := []string{"FY24", "FY25", "FY26"}
		for i := range 3 {
			p.Financials = append(p.Financials, Financial{Year: years[i], RevenueCr: s.rev[i], ProfitCr: s.pat[i], AssetsCr: round2(s.rev[i] * 1.3)})
		}
		out = append(out, p)
	}
	return out, nil
}

func slug(name string) string {
	var b strings.Builder
	dash := false
	for _, r := range strings.ToLower(name) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			dash = false
		} else if !dash && b.Len() > 0 {
			b.WriteByte('-')
			dash = true
		}
	}
	return strings.TrimSuffix(b.String(), "-")
}

func symbol(name string) string {
	w := strings.Fields(strings.ToUpper(name))
	if len(w) == 0 {
		return ""
	}
	s := w[0]
	if len(s) > 8 {
		s = s[:8]
	}
	if len(w) > 2 {
		s += string(w[1][0])
	}
	return fmt.Sprint(s)
}

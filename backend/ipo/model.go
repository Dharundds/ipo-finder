package ipo

import (
	"math"
	"sort"
	"time"
)

// IST is the timezone all IPO dates are expressed in.
var IST = time.FixedZone("IST", 5*3600+1800)

type Status string

const (
	StatusUpcoming Status = "upcoming"
	StatusOpen     Status = "open"
	StatusClosed   Status = "closed" // bidding over, awaiting listing
	StatusListed   Status = "listed"
)

type Type string

const (
	Mainboard Type = "mainboard"
	SME       Type = "sme"
)

// Date is a calendar date (no time) that marshals as YYYY-MM-DD.
type Date struct{ time.Time }

func NewDate(t time.Time) Date {
	y, m, d := t.In(IST).Date()
	return Date{time.Date(y, m, d, 0, 0, 0, 0, IST)}
}

func (d Date) IsZero() bool { return d.Time.IsZero() }

func (d Date) MarshalJSON() ([]byte, error) {
	if d.IsZero() {
		return []byte("null"), nil
	}
	return []byte(`"` + d.Format("2006-01-02") + `"`), nil
}

// Subscription: Total is always set; the category breakdown only when the source has it.
type Subscription struct {
	QIB       *float64 `json:"qib,omitempty"`
	NII       *float64 `json:"nii,omitempty"`
	Retail    *float64 `json:"retail,omitempty"`
	Employee  *float64 `json:"employee,omitempty"`
	Total     float64  `json:"total"`
	UpdatedAt string   `json:"updatedAt,omitempty"`
}

type Link struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

// GMPQuote is one website's grey-market premium for an IPO. GMP nil means the
// site lists the IPO but shows no GMP ("--"), which is different from ₹0.
type GMPQuote struct {
	Source    string   `json:"source"`
	URL       string   `json:"url"`
	GMP       *float64 `json:"gmp"`
	Low       *float64 `json:"low,omitempty"`
	High      *float64 `json:"high,omitempty"`
	UpdatedAt string   `json:"updatedAt,omitempty"`
}

type GMPSummary struct {
	Median  float64 `json:"median"`
	Min     float64 `json:"min"`
	Max     float64 `json:"max"`
	Spread  float64 `json:"spread"`
	Sources int     `json:"sources"`
}

type GMPPoint struct {
	Date   string  `json:"date"` // YYYY-MM-DD or RFC3339 for intraday snapshots
	GMP    float64 `json:"gmp"`
	Source string  `json:"source"`
	Label  string  `json:"label,omitempty"` // "Open day", "Close day", "Listing day"
}

type Financial struct {
	Year      string  `json:"year"`
	RevenueCr float64 `json:"revenueCr"`
	ProfitCr  float64 `json:"profitCr"`
	AssetsCr  float64 `json:"assetsCr"`
}

type Reservation struct {
	QIB    float64 `json:"qib"`
	NII    float64 `json:"nii"`
	Retail float64 `json:"retail"`
}

type IPO struct {
	ID             string        `json:"id"`
	Name           string        `json:"name"`
	Symbol         string        `json:"symbol"`
	Sector         string        `json:"sector"`
	About          string        `json:"about"`
	Type           Type          `json:"type"`
	Exchanges      []string      `json:"exchanges"`
	PriceLow       float64       `json:"priceLow"`
	PriceHigh      float64       `json:"priceHigh"`
	FaceValue      float64       `json:"faceValue"`
	LotSize        int           `json:"lotSize"`
	MinLots        int           `json:"minLots"`
	IssueSizeCr    float64       `json:"issueSizeCr"`
	FreshIssueCr   float64       `json:"freshIssueCr"`
	OFSCr          float64       `json:"ofsCr"`
	Reservation    Reservation   `json:"reservation"`
	OpenDate       Date          `json:"openDate"`
	CloseDate      Date          `json:"closeDate"`
	AllotmentDate  Date          `json:"allotmentDate"`
	RefundDate     Date          `json:"refundDate"`
	DematDate      Date          `json:"dematDate"`
	ListingDate    Date          `json:"listingDate"`
	Status         Status        `json:"status"`
	Subscription   *Subscription `json:"subscription,omitempty"`
	GMP            *float64      `json:"gmp,omitempty"` // consensus (median) GMP
	GMPQuotes      []GMPQuote    `json:"gmpQuotes,omitempty"`
	GMPSummary     *GMPSummary   `json:"gmpSummary,omitempty"`
	GMPHistory     []GMPPoint    `json:"gmpHistory,omitempty"`
	ListingDayGMP  *float64      `json:"listingDayGmp,omitempty"`
	ListingPrice   *float64      `json:"listingPrice,omitempty"`
	ListingPct     *float64      `json:"-"` // as reported by a source when the price itself isn't available
	AllotmentOut   bool          `json:"allotmentOut"`
	AllotmentURL   string        `json:"-"` // registrar link a source gave us
	AllotmentLinks []Link        `json:"allotmentLinks,omitempty"`
	SourceLinks    []Link        `json:"sourceLinks,omitempty"`
	DetailURL      string        `json:"-"`
	DetailLoaded   bool          `json:"detailLoaded"`

	detailMaxRetailLots int
	Registrar           string      `json:"registrar"`
	LeadManagers        []string    `json:"leadManagers"`
	Financials          []Financial `json:"financials,omitempty"`
	Source              string      `json:"source"`

	// Derived, filled in by Finalize.
	MinInvestment    float64  `json:"minInvestment"`
	MaxRetailLots    int      `json:"maxRetailLots"`
	EstListingGain   *float64 `json:"estListingGainPct,omitempty"`
	ActualListingPct *float64 `json:"listingGainPct,omitempty"`
}

// Finalize computes status and derived numbers relative to now.
func (p *IPO) Finalize(now time.Time) {
	p.Status = ComputeStatus(p, now)
	if p.MinLots < 1 {
		p.MinLots = 1
	}
	perLot := float64(p.LotSize) * p.PriceHigh
	p.MinInvestment = perLot * float64(p.MinLots)
	if perLot > 0 {
		// Retail (RII) individual cap is ₹2,00,000.
		p.MaxRetailLots = int(math.Floor(200000 / perLot))
		if p.detailMaxRetailLots > 0 {
			p.MaxRetailLots = p.detailMaxRetailLots
		}
		if p.MaxRetailLots < p.MinLots {
			p.MaxRetailLots = p.MinLots
		}
	}
	p.GMPSummary = summarize(p.GMPQuotes)
	if p.GMPSummary != nil {
		m := p.GMPSummary.Median
		p.GMP = &m
	}
	if p.ListingPrice == nil && p.ListingPct != nil && p.PriceHigh > 0 {
		lp := round2(p.PriceHigh * (1 + *p.ListingPct/100))
		p.ListingPrice = &lp
	}
	p.AllotmentLinks = AllotmentLinks(p.Registrar, p.AllotmentURL)
	if p.GMP != nil && p.PriceHigh > 0 {
		g := round2(*p.GMP / p.PriceHigh * 100)
		p.EstListingGain = &g
	}
	if p.ListingPrice != nil && p.PriceHigh > 0 {
		g := round2((*p.ListingPrice - p.PriceHigh) / p.PriceHigh * 100)
		p.ActualListingPct = &g
	}
}

// ComputeStatus: bidding runs 10:00 on open date to 17:00 on close date, IST.
func ComputeStatus(p *IPO, now time.Time) Status {
	now = now.In(IST)
	if p.OpenDate.IsZero() {
		return StatusUpcoming
	}
	openAt := p.OpenDate.Add(10 * time.Hour)
	closeAt := p.CloseDate.Add(17 * time.Hour)
	switch {
	case now.Before(openAt):
		return StatusUpcoming
	case now.Before(closeAt):
		return StatusOpen
	case !p.ListingDate.IsZero() && !now.Before(p.ListingDate.Add(10*time.Hour)):
		return StatusListed
	default:
		return StatusClosed
	}
}

func summarize(qs []GMPQuote) *GMPSummary {
	var v []float64
	for _, q := range qs {
		if q.GMP != nil {
			v = append(v, *q.GMP)
		}
	}
	if len(v) == 0 {
		return nil
	}
	sort.Float64s(v)
	med := v[len(v)/2]
	if len(v)%2 == 0 {
		med = (v[len(v)/2-1] + v[len(v)/2]) / 2
	}
	return &GMPSummary{Median: round2(med), Min: v[0], Max: v[len(v)-1], Spread: round2(v[len(v)-1] - v[0]), Sources: len(v)}
}

func round2(f float64) float64 { return math.Round(f*100) / 100 }

// AddBusinessDays moves n weekdays forward (or back when n < 0).
func AddBusinessDays(t time.Time, n int) time.Time {
	step := 1
	if n < 0 {
		step, n = -1, -n
	}
	for n > 0 {
		t = t.AddDate(0, 0, step)
		if wd := t.Weekday(); wd != time.Saturday && wd != time.Sunday {
			n--
		}
	}
	return t
}

package ipo

import (
	"context"
	"io"
	"regexp"
	"strings"
	"time"

	"golang.org/x/net/html"
)

const (
	investorGainBase = "https://www.investorgain.com"
	investorGainList = investorGainBase + "/report/live-ipo-gmp/331/"
)

var pctInParens = regexp.MustCompile(`\((-?\d+(?:\.\d+)?)%\)`)

// parseInvestorGain reads the live IPO GMP report. Each cell carries a
// data-label attribute, which is what we key on rather than column order.
func parseInvestorGain(r io.Reader, now time.Time) ([]IPO, error) {
	doc, err := html.Parse(r)
	if err != nil {
		return nil, err
	}
	var out []IPO
	for _, tr := range findAll(doc, isTag("tr")) {
		cells := map[string]*html.Node{}
		for c := tr.FirstChild; c != nil; c = c.NextSibling {
			if c.Type == html.ElementNode && c.Data == "td" {
				if l := attr(c, "data-label"); l != "" {
					cells[l] = c
				}
			}
		}
		nameCell := cells["Name"]
		if nameCell == nil {
			continue
		}
		a := first(nameCell, isTag("a"))
		if a == nil {
			continue
		}
		name := text(a)
		if name == "" {
			continue
		}
		p := IPO{ID: slug(name), Name: name, Symbol: symbol(name), Source: "live", Type: Mainboard, MinLots: 1, Exchanges: []string{"NSE", "BSE"}}
		p.SourceLinks = append(p.SourceLinks, Link{Name: "InvestorGain", URL: investorGainBase + attr(a, "href")})

		var badges []string
		for _, b := range findAll(nameCell, func(n *html.Node) bool { return n.Type == html.ElementNode && hasClass(n, "badge") }) {
			badges = append(badges, text(b))
		}
		if len(badges) > 0 {
			switch t := strings.ToUpper(badges[0]); {
			case strings.Contains(t, "NSE SME"):
				p.Type, p.Exchanges, p.MinLots = SME, []string{"NSE Emerge"}, 2
			case strings.Contains(t, "BSE SME"):
				p.Type, p.Exchanges, p.MinLots = SME, []string{"BSE SME"}, 2
			}
		}
		for _, b := range badges {
			if strings.EqualFold(b, "Allotted") {
				p.AllotmentOut = true
			}
		}
		// The "Allotted" badge links straight to the registrar's allotment page.
		for _, l := range findAll(nameCell, isTag("a")) {
			if attr(l, "title") == "Check Allotment" {
				p.AllotmentURL = attr(l, "href")
			}
		}
		// Listed rows show "<listing price> (18.46%)". The price itself is
		// mangled by Cloudflare email protection, so only the % is used.
		for _, s := range findAll(nameCell, func(n *html.Node) bool {
			return n.Type == html.ElementNode && (hasClass(n, "text-success") || hasClass(n, "text-danger"))
		}) {
			if m := pctInParens.FindStringSubmatch(text(s)); m != nil {
				if v, ok := firstNum(m[1]); ok {
					p.ListingPct = &v
				}
			}
		}

		cell := func(label string) string {
			if c := cells[label]; c != nil {
				return text(c)
			}
			return ""
		}

		if v, ok := firstNum(cell("Price (₹)")); ok {
			p.PriceLow, p.PriceHigh = v, v
		}
		if v, ok := firstNum(cell("IPO Size")); ok {
			p.IssueSizeCr = v
		}
		if v, ok := firstNum(cell("Lot")); ok {
			p.LotSize = int(v)
		}
		if s := cell("Sub"); strings.HasSuffix(strings.TrimSpace(s), "x") {
			if v, ok := firstNum(s); ok {
				p.Subscription = &Subscription{Total: v}
			}
		}

		updated := cell("Updated-On")
		q := GMPQuote{Source: "InvestorGain", URL: p.SourceLinks[0].URL, UpdatedAt: updated}
		gmpText := cell("GMP")
		lines := strings.Split(gmpText, "\n")
		if !strings.Contains(lines[0], "--") {
			if v, ok := firstNum(strings.TrimPrefix(lines[0], "₹")); ok {
				q.GMP = &v
			}
		}
		if len(lines) > 1 {
			if n := numbers(lines[1]); len(n) >= 2 {
				q.Low, q.High = &n[0], &n[1]
			}
		}
		p.GMPQuotes = append(p.GMPQuotes, q)

		dated := func(label, hist string) Date {
			raw := cell(label)
			parts := strings.Split(raw, "\n")
			d, _ := parseDayMonth(parts[0], now)
			if len(parts) > 1 && strings.Contains(parts[1], "GMP:") && !d.IsZero() {
				if v, ok := firstNum(strings.SplitN(parts[1], "GMP:", 2)[1]); ok {
					p.GMPHistory = append(p.GMPHistory, GMPPoint{Date: d.Format("2006-01-02"), GMP: v, Source: "InvestorGain", Label: hist})
					if label == "Listing" {
						p.ListingDayGMP = &v
					}
				}
			}
			return d
		}
		p.OpenDate = dated("Open", "Open day")
		p.CloseDate = dated("Close", "Close day")
		p.AllotmentDate = dated("BoA Dt", "")
		p.ListingDate = dated("Listing", "Listing day")
		if !p.AllotmentDate.IsZero() {
			// Refunds and demat credit happen the working day after allotment (T+2).
			p.RefundDate = NewDate(AddBusinessDays(p.AllotmentDate.Time, 1))
			p.DematDate = p.RefundDate
		}
		out = append(out, p)
	}
	return out, nil
}

func fetchInvestorGain(ctx context.Context, now time.Time) ([]IPO, error) {
	body, err := fetchText(ctx, investorGainList)
	if err != nil {
		return nil, err
	}
	return parseInvestorGain(strings.NewReader(body), now)
}

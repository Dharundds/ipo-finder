package ipo

import (
	"context"
	"encoding/json"
	"io"
	"regexp"
	"strings"
	"time"

	"golang.org/x/net/html"
)

const (
	ipoWatchBase = "https://ipowatch.in"
	ipoWatchGMP  = ipoWatchBase + "/ipo-grey-market-premium-latest-ipo-gmp/"
)

type watchRow struct {
	Name, DetailURL, Type, Status, Updated string
	GMP                                    *float64
	PriceLow, PriceHigh                    float64
	Open, Close                            Date
}

type watchListing struct {
	Name        string
	IssuePrice  float64
	ListPrice   float64
	ListingDate Date
}

// parseIPOWatch reads the GMP table (rows whose name links have class
// ipo-name-link) and the recently-listed table (cells with data-label).
func parseIPOWatch(r io.Reader, now time.Time) ([]watchRow, []watchListing, error) {
	doc, err := html.Parse(r)
	if err != nil {
		return nil, nil, err
	}
	var rows []watchRow
	var listed []watchListing
	for _, tr := range findAll(doc, isTag("tr")) {
		var tds []*html.Node
		for c := tr.FirstChild; c != nil; c = c.NextSibling {
			if c.Type == html.ElementNode && c.Data == "td" {
				tds = append(tds, c)
			}
		}
		if len(tds) == 0 {
			continue
		}
		if a := first(tds[0], func(n *html.Node) bool {
			return n.Type == html.ElementNode && n.Data == "a" && hasClass(n, "ipo-name-link")
		}); a != nil && len(tds) >= 9 {
			w := watchRow{Name: text(a), DetailURL: ipoWatchBase + attr(a, "href")}
			w.setNumbers(text(tds[1]), text(tds[3]), text(tds[5]), now)
			w.Type, w.Status, w.Updated = text(tds[6]), text(tds[7]), text(tds[8])
			rows = append(rows, w)
			continue
		}
		if attr(tds[0], "data-label") == "Company" {
			l := watchListing{Name: text(tds[0])}
			for _, td := range tds[1:] {
				switch attr(td, "data-label") {
				case "Issue Price":
					l.IssuePrice, _ = firstNum(text(td))
				case "List Price":
					l.ListPrice, _ = firstNum(text(td))
				case "List Date":
					l.ListingDate, _ = parseDayMonth(text(td), now)
				}
			}
			if l.Name != "" && l.ListPrice > 0 {
				listed = append(listed, l)
			}
		}
	}
	return rows, listed, nil
}

func fetchIPOWatch(ctx context.Context, now time.Time) ([]watchRow, []watchListing, error) {
	body, err := fetchText(ctx, ipoWatchGMP)
	if err != nil {
		return nil, nil, err
	}
	rows, listed, err := parseIPOWatch(strings.NewReader(body), now)
	if err != nil {
		return nil, nil, err
	}
	seen := map[string]bool{}
	for _, w := range rows {
		seen[w.DetailURL] = true
	}
	for _, w := range parseIPOWatchEmbedded(body, now) {
		if !seen[w.DetailURL] {
			seen[w.DetailURL] = true
			rows = append(rows, w)
		}
	}
	return rows, listed, nil
}

// The visible GMP table only holds its first page (10 IPOs). The whole table is
// in the page too, as JSON inside a JavaScript string (so quotes appear as \").
var embeddedRowRe = regexp.MustCompile(`\{\\"id\\":\d+,\\"ipoName\\":[^{}]*\}`)

func parseIPOWatchEmbedded(body string, now time.Time) []watchRow {
	var rows []watchRow
	for _, m := range embeddedRowRe.FindAllString(body, -1) {
		var inner string
		if json.Unmarshal([]byte(`"`+m+`"`), &inner) != nil {
			continue
		}
		var e struct {
			Name    string `json:"ipoName"`
			Slug    string `json:"ipo_slug"`
			GMP     string `json:"ipoGmp"`
			Band    string `json:"priceBand"`
			Dates   string `json:"IPODate"`
			Type    string `json:"Type"`
			Status  string `json:"Status"`
			Updated string `json:"LastUpdated"`
		}
		if json.Unmarshal([]byte(inner), &e) != nil || strings.TrimSpace(e.Name) == "" || e.Slug == "" {
			continue
		}
		w := watchRow{Name: strings.TrimSpace(e.Name), DetailURL: ipoWatchBase + "/" + e.Slug + "/", Type: e.Type, Status: e.Status, Updated: e.Updated}
		w.setNumbers(e.GMP, e.Band, e.Dates, now)
		rows = append(rows, w)
	}
	return rows
}

// setNumbers reads "₹13", "₹450 - ₹473" and "04 Dec - 08 Dec".
func (w *watchRow) setNumbers(gmp, band, dates string, now time.Time) {
	if strings.ContainsAny(gmp, "0123456789") {
		if v, ok := firstNum(strings.NewReplacer("₹", "", "+", "").Replace(gmp)); ok {
			w.GMP = &v
		}
	}
	if n := numbers(band); len(n) == 1 {
		w.PriceLow, w.PriceHigh = n[0], n[0]
	} else if len(n) >= 2 {
		w.PriceLow, w.PriceHigh = n[0], n[1]
	}
	if parts := strings.SplitN(dates, " - ", 2); len(parts) == 2 {
		w.Open, _ = parseDayMonth(parts[0], now)
		w.Close, _ = parseDayMonth(parts[1], now)
	}
}

// ---- detail page ----

type Detail struct {
	Registrar     string
	LeadManagers  []string
	FaceValue     float64
	MinLots       int
	MaxRetailLots int
	FreshCr, OFS  *float64
	RetailPct     float64
	Financials    []Financial
}

var (
	registrarRe = regexp.MustCompile(`\\?"registrar\\?"\s*:\s*\\?"([^"\\]+)`)
	leadRe      = regexp.MustCompile(`\\?"leadManagerName\\?"\s*:\s*\\?"([^"\\]+)`)
)

func parseIPOWatchDetail(body string) Detail {
	var d Detail
	if m := registrarRe.FindStringSubmatch(body); m != nil {
		d.Registrar = strings.TrimSpace(m[1])
	}
	seen := map[string]bool{}
	for _, m := range leadRe.FindAllStringSubmatch(body, -1) {
		if n := strings.TrimSpace(m[1]); n != "" && !seen[n] {
			seen[n] = true
			d.LeadManagers = append(d.LeadManagers, n)
		}
	}
	doc, err := html.Parse(strings.NewReader(body))
	if err != nil {
		return d
	}
	for _, table := range findAll(doc, isTag("table")) {
		var rows [][]string
		for _, tr := range findAll(table, isTag("tr")) {
			var cells []string
			for c := tr.FirstChild; c != nil; c = c.NextSibling {
				if c.Type == html.ElementNode && (c.Data == "td" || c.Data == "th") {
					cells = append(cells, strings.ReplaceAll(text(c), "\n", " "))
				}
			}
			if len(cells) > 0 {
				rows = append(rows, cells)
			}
		}
		if len(rows) == 0 {
			continue
		}
		switch head := strings.ToLower(rows[0][0]); {
		case head == "application":
			for _, r := range rows[1:] {
				if len(r) < 2 {
					continue
				}
				l := strings.ToLower(r[0])
				if strings.Contains(l, "retail") {
					if v, ok := firstNum(r[1]); ok {
						if strings.Contains(l, "(min)") {
							d.MinLots = int(v)
						} else if strings.Contains(l, "(max)") {
							d.MaxRetailLots = int(v)
						}
					}
				}
			}
		case head == "period ended":
			// Columns are newest first; keep up to three full financial years.
			var income, pat, assets []string
			for _, r := range rows[1:] {
				switch strings.ToLower(r[0]) {
				case "total income":
					income = r
				case "profit after tax":
					pat = r
				case "assets":
					assets = r
				}
			}
			for i := len(rows[0]) - 1; i >= 1; i-- {
				label := rows[0][i]
				if !strings.Contains(strings.ToUpper(label), "MAR") || i >= len(income) || i >= len(pat) {
					continue
				}
				f := Financial{Year: "FY" + label[len(label)-2:]}
				f.RevenueCr, _ = firstNum(income[i])
				f.ProfitCr, _ = firstNum(pat[i])
				if i < len(assets) {
					f.AssetsCr, _ = firstNum(assets[i])
				}
				d.Financials = append(d.Financials, f)
			}
			if len(d.Financials) > 3 {
				d.Financials = d.Financials[len(d.Financials)-3:]
			}
		default:
			for _, r := range rows {
				if len(r) < 2 {
					continue
				}
				switch strings.ToLower(r[0]) {
				case "face value":
					d.FaceValue, _ = firstNum(r[1])
				case "fresh issue":
					if v, ok := firstNum(r[1]); ok {
						d.FreshCr = &v
					}
				case "offer for sale":
					if v, ok := firstNum(r[1]); ok {
						d.OFS = &v
					}
				case "retail portion":
					d.RetailPct, _ = firstNum(r[1])
				}
			}
		}
	}
	return d
}

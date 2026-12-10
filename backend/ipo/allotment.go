package ipo

import "strings"

// Registrar allotment-status pages. Each was checked to load (HTTP 200) on
// 2026-12-09, except Bigshare, which returns 403 to non-browser clients but is
// the registrar's published allotment page. All of them ask for PAN or
// application number plus a CAPTCHA, so users check there themselves.
var registrars = []struct {
	keywords []string
	name     string
	url      string
}{
	{[]string{"intime", "mufg", "link intime"}, "MUFG Intime (Link Intime)", "https://in.mpms.mufg.com/Initial_Offer/public-issues.html"},
	{[]string{"kfin", "karvy"}, "KFin Technologies", "https://ipostatus.kfintech.com/"},
	{[]string{"bigshare"}, "Bigshare Services", "https://ipo.bigshareonline.com/IPO_Status.html"},
	{[]string{"skyline"}, "Skyline Financial", "https://www.skylinerta.com/ipo.php"},
	{[]string{"cameo"}, "Cameo Corporate", "https://ipo.cameoindia.com/"},
	{[]string{"purva"}, "Purva Sharegistry", "https://www.purvashare.com/investor-service/ipo-query"},
	{[]string{"maashitla"}, "Maashitla Securities", "https://maashitla.com/allotment-status/public-issues"},
	{[]string{"mas services", "masserv"}, "MAS Services", "https://www.masserv.com/opt.asp"},
}

var exchangeAllotment = []Link{
	{Name: "BSE allotment status", URL: "https://www.bseindia.com/investors/appli_check.aspx"},
	{Name: "NSE allotment status", URL: "https://www.nseindia.com/invest/check-trades-bids-verify-ipo-bids"},
}

// AllotmentLinks returns the registrar's page first (if known), then BSE and NSE.
func AllotmentLinks(registrar, sourceURL string) []Link {
	var out []Link
	r := strings.ToLower(registrar)
	for _, reg := range registrars {
		for _, k := range reg.keywords {
			if r != "" && strings.Contains(r, k) || sourceURL != "" && strings.Contains(sourceURL, strings.ReplaceAll(k, " ", "")) {
				out = append(out, Link{Name: reg.name, URL: reg.url})
				goto done
			}
		}
	}
	if sourceURL != "" && strings.HasPrefix(sourceURL, "https://") {
		name := "Registrar allotment page"
		if registrar != "" {
			name = registrar
		}
		out = append(out, Link{Name: name, URL: sourceURL})
	}
done:
	return append(out, exchangeAllotment...)
}

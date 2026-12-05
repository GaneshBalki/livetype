package main

import (
	"encoding/json"
	"html"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

var ldRe = regexp.MustCompile(`(?s)<script type="application/ld\+json">(.*?)</script>`)

// Every tool page (and the diff checker) has a guide and valid FAQ JSON-LD.
func TestToolPagesGuideAndLD(t *testing.T) {
	mux := routes(nil, nil, nil)
	for _, tl := range tools {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest("GET", tl.URL(), nil))
		body := rec.Body.String()
		if rec.Code != 200 {
			t.Fatalf("%s: status %d", tl.URL(), rec.Code)
		}
		g := tl.Guide()
		if g == nil || len(g.FAQ) < 2 || len(g.Steps) == 0 {
			t.Fatalf("%s: missing guide", tl.Slug)
		}
		m := ldRe.FindStringSubmatch(body)
		if m == nil {
			t.Fatalf("%s: no JSON-LD", tl.URL())
		}
		var ld []map[string]any
		if err := json.Unmarshal([]byte(m[1]), &ld); err != nil {
			t.Fatalf("%s: bad JSON-LD: %v", tl.URL(), err)
		}
		if len(ld) != 2 || ld[1]["@type"] != "FAQPage" || len(ld[1]["mainEntity"].([]any)) != len(g.FAQ) {
			t.Fatalf("%s: unexpected JSON-LD %v", tl.URL(), ld)
		}
		for _, f := range g.FAQ {
			if !strings.Contains(body, html.EscapeString(f.Q)) {
				t.Fatalf("%s: question not shown on page: %q", tl.URL(), f.Q)
			}
		}
		if !strings.Contains(body, `class="foot tl-foot"`) {
			t.Fatalf("%s: missing footer", tl.URL())
		}
	}
}

// Tool pages without Share live block every network request; live tools and other pages do not.
func TestToolCSPLock(t *testing.T) {
	mux := routes(nil, nil, nil)
	for path, locked := range map[string]bool{"/tools/jwt": true, "/tools/hash": true, "/tools": true, "/tools/json": false, "/tools/markdown": false, "/diff": false, "/": false} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest("GET", path, nil))
		if got := strings.Contains(rec.Header().Get("Content-Security-Policy"), "connect-src 'none'"); got != locked {
			t.Errorf("%s: locked=%v, want %v (CSP %q)", path, got, locked, rec.Header().Get("Content-Security-Policy"))
		}
	}
}

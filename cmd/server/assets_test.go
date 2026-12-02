package main

import (
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

func TestAssetTagging(t *testing.T) {
	get := func(h http.HandlerFunc, url string, hdr ...string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("GET", url, nil)
		if len(hdr) == 2 {
			req.Header.Set(hdr[0], hdr[1])
		}
		w := httptest.NewRecorder()
		h(w, req)
		return w
	}
	home := get(page("index.html"), "/").Body.String()
	if !strings.Contains(home, `href="/css/style.css?v=`+assetTag+`"`) || !strings.Contains(home, `href="/img/favicon.svg?v=`+assetTag+`"`) {
		t.Fatal("home page asset refs not tagged")
	}
	js := get(serveAsset, "/js/tools.js").Body.String()
	if untagged := regexp.MustCompile(`from '\./[\w-]+\.js'`).FindString(js); untagged != "" || !strings.Contains(js, "toolcore.js?v="+assetTag) {
		t.Fatalf("module import not tagged: %q", untagged)
	}
	if cc := get(serveAsset, "/css/style.css?v="+assetTag).Header().Get("Cache-Control"); !strings.Contains(cc, "immutable") {
		t.Fatalf("tagged asset cache = %q", cc)
	}
	w := get(serveAsset, "/css/style.css?v=old")
	if cc := w.Header().Get("Cache-Control"); cc != "no-cache" {
		t.Fatalf("old tag cache = %q", cc)
	}
	if c := get(serveAsset, "/css/style.css", "If-None-Match", w.Header().Get("ETag")).Code; c != http.StatusNotModified {
		t.Fatalf("revalidate = %d, want 304", c)
	}
	if c := get(serveAsset, "/js/missing.js").Code; c != http.StatusNotFound {
		t.Fatalf("missing = %d", c)
	}
}

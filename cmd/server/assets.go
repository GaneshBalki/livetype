package main

// Every reference to a static file carries a release tag (?v=…), a hash of all
// embedded files. Tagged requests may be cached for a year by browsers and
// Cloudflare; a new deploy changes the tag, so nobody gets stale files.

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"html/template"
	"io/fs"
	"net/http"
	"path"
	"regexp"
	"sort"
	"strings"
	"time"

	"livetype/web"
)

type asset struct {
	body []byte
	etag string
}

var (
	// src="/js/x.js" or href="/img/favicon.svg?v=4" in HTML.
	htmlRef = regexp.MustCompile(`((?:src|href)="/(?:css|js|img)/[\w.-]+)(?:\?v=\w+)?"`)
	// from './x.js' and import('./x.js') between modules.
	importRef = regexp.MustCompile(`((?:from|import)\s*\(?\s*'\./[\w-]+\.js)'`)
	// url(/css/x.woff2) in CSS, so self-hosted fonts are cached like everything else.
	cssRef           = regexp.MustCompile(`(url\(/css/[\w.-]+)\)`)
	assetTag, assets = loadAssets()
)

func loadAssets() (string, map[string]asset) {
	raw := map[string][]byte{}
	var names []string
	fs.WalkDir(web.FS, ".", func(p string, d fs.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			raw[p], _ = fs.ReadFile(web.FS, p)
			names = append(names, p)
		}
		return err
	})
	sort.Strings(names)
	h := sha256.New()
	for _, p := range names {
		h.Write([]byte(p))
		h.Write(raw[p])
	}
	tag := hex.EncodeToString(h.Sum(nil))[:10]
	out := make(map[string]asset, len(raw))
	for p, b := range raw {
		if strings.HasSuffix(p, ".js") {
			b = importRef.ReplaceAll(b, []byte("$1?v="+tag+"'"))
		}
		if strings.HasSuffix(p, ".css") {
			b = cssRef.ReplaceAll(b, []byte("$1?v="+tag+")"))
		}
		sum := sha256.Sum256(b)
		out["/"+p] = asset{b, `"` + hex.EncodeToString(sum[:8]) + `"`}
	}
	return tag, out
}

func tagRefs(b []byte) []byte {
	return htmlRef.ReplaceAll(b, []byte(`${1}?v=`+assetTag+`"`))
}

// serveAsset serves /css/, /js/ and /img/ files from memory.
func serveAsset(w http.ResponseWriter, r *http.Request) {
	a, ok := assets[r.URL.Path]
	if !ok {
		http.NotFound(w, r)
		return
	}
	if r.URL.Query().Get("v") == assetTag {
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		w.Header().Set("Cache-Control", "no-cache") // untagged or an old tag: always check
	}
	w.Header().Set("ETag", a.etag)
	http.ServeContent(w, r, path.Base(r.URL.Path), time.Time{}, bytes.NewReader(a.body))
}

// page serves the same HTML for every room; the page's JS reads the room ID
// from the path and finds out over the websocket whether the room exists.
func page(name string) http.HandlerFunc {
	b := tagRefs(assets["/"+name].body)
	return func(w http.ResponseWriter, r *http.Request) {
		http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(b))
	}
}

// parseTmpl parses HTML templates with their asset references tagged.
func parseTmpl(names ...string) *template.Template {
	var t *template.Template
	for _, n := range names {
		if t == nil {
			t = template.New(n)
		} else {
			t = t.New(n)
		}
		template.Must(t.Parse(string(tagRefs(assets["/"+n].body))))
	}
	return t
}

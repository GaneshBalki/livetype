package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"runtime/debug"
	"strings"
	"syscall"
	"time"

	"livetype/internal/room"
	"livetype/internal/store"
	"livetype/internal/ws"
)

func main() {
	port := env("PORT", "8080")
	if os.Getenv("GOMEMLIMIT") == "" {
		debug.SetMemoryLimit(400 << 20) // collect garbage harder before Render free's 512 MB
	}
	mgr := room.NewManager(room.Config{
		IdleTTL:     envDuration("ROOM_IDLE_TTL", 6*time.Hour),
		MaxAge:      envDuration("ROOM_MAX_AGE", 24*time.Hour),
		WriterGrace: envDuration("WRITER_GRACE", 10*time.Second),
	})
	wsh := &ws.Handler{Rooms: mgr}
	g := newGuard()
	if o := os.Getenv("ALLOWED_ORIGIN"); o != "" {
		wsh.OriginPatterns = []string{o}
	}

	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           securityHeaders(routes(mgr, wsh, g)),
		ReadHeaderTimeout: 10 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	// With DATABASE_URL set, sessions are saved to Postgres and survive
	// restarts and redeploys; without it they live in memory only.
	if url := os.Getenv("DATABASE_URL"); url != "" {
		octx, cancel := context.WithTimeout(ctx, 30*time.Second)
		st, err := store.Open(octx, url)
		cancel()
		if err != nil {
			// A database outage (or used-up quota) must not take the site down: keep sessions in memory.
			log.Printf("database unavailable, sessions kept in memory only: %v", err)
		} else {
			defer st.Close()
			mgr.UseStore(st)
			go mgr.RunSaver(ctx, 2*time.Second)
			log.Print("saving sessions to the database")
		}
	} else {
		log.Print("DATABASE_URL not set: sessions are lost on restart")
	}
	go mgr.RunJanitor(ctx, time.Minute)
	go func() {
		for t := time.NewTicker(time.Minute); ; {
			select {
			case <-ctx.Done():
				return
			case now := <-t.C:
				g.prune(now)
			}
		}
	}()
	go func() {
		log.Printf("listening on :%s", port)
		if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()

	<-ctx.Done()
	log.Print("shutting down")
	sctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(sctx); err != nil {
		log.Printf("http shutdown: %v", err)
	}
	mgr.SaveAll(sctx) // before disconnecting, so reconnecting clients find the latest text
	mgr.CloseAll()
	done := make(chan struct{})
	go func() { wsh.Wait(); close(done) }()
	select {
	case <-done:
	case <-sctx.Done():
		log.Print("timed out waiting for websockets to close")
	}
}

func routes(mgr *room.Manager, wsh *ws.Handler, g *guard) *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /css/", serveAsset)
	mux.HandleFunc("GET /js/", serveAsset)
	mux.HandleFunc("GET /img/", serveAsset)
	mux.HandleFunc("GET /{$}", page("index.html"))
	mux.HandleFunc("GET /privacy", page("privacy.html"))
	mux.HandleFunc("GET /diff", diffHandler)
	mux.HandleFunc("GET /tools", toolHandler)
	mux.HandleFunc("GET /tools/{slug}", toolHandler)
	mux.HandleFunc("GET /h/{roomId}", page("host.html"))
	mux.HandleFunc("GET /v/{roomId}", page("view.html"))
	mux.Handle("GET /ws/{roomId}", g.limitConns(wsh))
	mux.HandleFunc("GET /robots.txt", func(w http.ResponseWriter, _ *http.Request) {
		io.WriteString(w, "User-agent: *\nDisallow: /h/\nDisallow: /v/\nDisallow: /api/\nSitemap: https://devshire.in/sitemap.xml\n")
	})
	mux.HandleFunc("GET /sitemap.xml", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/xml")
		io.WriteString(w, sitemapXML())
	})
	// Hovering a link to another tool fetches that page early, so it opens at once (Chromium only).
	// Only public pages are listed; live rooms (/h/, /v/) and the API are never prefetched.
	mux.HandleFunc("GET /speculation.json", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/speculationrules+json")
		io.WriteString(w, `{"prefetch":[{"where":{"or":[{"href_matches":"/"},{"href_matches":"/tools"},{"href_matches":"/tools/*"},{"href_matches":"/diff"},{"href_matches":"/privacy"}]},"eagerness":"moderate"}]}`)
	})
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	mux.HandleFunc("POST /api/rooms", func(w http.ResponseWriter, r *http.Request) {
		if !g.allowRoom(ws.ClientIP(r), time.Now()) {
			http.Error(w, "You started a lot of sessions. Try again in a few minutes.", http.StatusTooManyRequests)
			return
		}
		id, key, err := mgr.Create()
		if err != nil {
			http.Error(w, "Too many active sessions. Try again later.", http.StatusServiceUnavailable)
			return
		}
		log.Printf("room %s created", id)
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		json.NewEncoder(w).Encode(map[string]string{
			"roomId":    id,
			"hostKey":   key,
			"hostUrl":   "/h/" + id + "#k=" + key,
			"viewerUrl": "/v/" + id,
		})
	})
	return mux
}

const csp = "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", csp)
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Strict-Transport-Security", "max-age=31536000")
		h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		if !strings.HasPrefix(r.URL.Path, "/h/") && !strings.HasPrefix(r.URL.Path, "/v/") {
			h.Set("Speculation-Rules", `"/speculation.json"`)
		}
		next.ServeHTTP(w, r)
	})
}

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func envDuration(key string, def time.Duration) time.Duration {
	v := os.Getenv(key)
	if v == "" {
		return def
	}
	d, err := time.ParseDuration(v)
	if err != nil || d <= 0 {
		log.Fatalf("%s: want a positive duration like 90s or 6h, got %q", key, v)
	}
	return d
}

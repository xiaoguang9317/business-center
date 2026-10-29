// Package web serves the React frontend that is built into web/dist
// (cd frontend && npm run build) and embedded in the binary.
package web

import (
	"embed"
	"io/fs"
	"net/http"
	"path"
	"strings"
)

//go:embed all:dist
var files embed.FS

const notBuilt = `<!doctype html><meta charset="utf-8"><title>Frontend not built</title>
<body style="font:15px/1.6 system-ui;max-width:640px;margin:10vh auto;padding:0 16px">
<h1>Frontend not built</h1>
<p>The API is running, but no UI is embedded in this binary.</p>
<p><b>Development:</b> <code>cd frontend &amp;&amp; npm run dev</code>, then open <a href="http://localhost:5173">http://localhost:5173</a>.</p>
<p><b>Production:</b> <code>cd frontend &amp;&amp; npm run build</code>, then rebuild/restart the Go server.</p>`

// Handler serves static assets and falls back to index.html for client-side
// routes such as /licenses or /verify.
func Handler() http.Handler {
	dist, _ := fs.Sub(files, "dist")
	index, err := fs.ReadFile(dist, "index.html")
	if err != nil {
		return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.WriteHeader(http.StatusServiceUnavailable)
			w.Write([]byte(notBuilt))
		})
	}
	assets := http.FileServer(http.FS(dist))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if p != "" && p != "index.html" {
			if st, err := fs.Stat(dist, p); err == nil && !st.IsDir() {
				if strings.HasPrefix(p, "assets/") {
					// Vite fingerprints these file names, so they never change.
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				} else {
					w.Header().Set("Cache-Control", "no-cache")
				}
				assets.ServeHTTP(w, r)
				return
			}
			// a missing file with an extension is a real 404, not a page route
			if path.Ext(p) != "" {
				http.NotFound(w, r)
				return
			}
			// static pages without the extension: /privacy serves privacy.html
			if page, err := fs.ReadFile(dist, p+".html"); err == nil {
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				w.Header().Set("Cache-Control", "no-cache")
				w.Write(page)
				return
			}
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		w.Write(index)
	})
}

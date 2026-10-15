// Command server runs Business Center: the JSON API plus the embedded web UI.
package main

import (
	_ "time/tzdata" // IANA zones even where the OS has none (Vercel, distroless)

	"context"
	"encoding/json"
	"errors"
	"html"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"businesscenter/internal/app"
	"businesscenter/internal/platform/config"
)

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stdout, nil)))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	cfg := config.Load()
	err := app.Run(ctx, cfg)
	if err == nil {
		return
	}
	slog.Error("fatal", "err", err)
	// On Vercel a crash only shows "FUNCTION_INVOCATION_FAILED"; explain the
	// problem in the browser instead (the public message holds no secrets).
	if config.Serverless() {
		msg := "Startup failed: " + err.Error()
		var se *app.StartupError
		if errors.As(err, &se) {
			msg = se.Public // database errors: details stay in the logs
		}
		serveStartupError(ctx, cfg.Addr, msg)
		return
	}
	os.Exit(1)
}

func serveStartupError(ctx context.Context, addr, msg string) {
	page := `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Server not configured</title>
<body style="font:15px/1.6 system-ui;max-width:640px;margin:12vh auto;padding:0 16px;color:#11131B">
<h1 style="font-size:22px">The server couldn't start</h1><p>` + html.EscapeString(msg) + `</p></body>`
	srv := &http.Server{Addr: addr, ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusServiceUnavailable)
			json.NewEncoder(w).Encode(map[string]string{"error": msg})
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusServiceUnavailable)
		w.Write([]byte(page))
	})}
	go func() { <-ctx.Done(); srv.Close() }()
	srv.ListenAndServe()
}

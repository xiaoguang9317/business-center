// Package app is the composition root: it builds the platform services,
// constructs every module and serves them over HTTP.
// To add a module: create internal/modules/<name> with a Module type
// (Name + Routes) and a Permissions list, then add it to the catalog and
// the modules slice below.
package app

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"slices"
	"strings"
	"time"

	"businesscenter/internal/modules/calls"
	"businesscenter/internal/modules/identity"
	"businesscenter/internal/modules/jobs"
	"businesscenter/internal/modules/licensing"
	"businesscenter/internal/modules/licensing/keys"
	"businesscenter/internal/modules/tickets"
	"businesscenter/internal/platform"
	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/config"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/images"
	"businesscenter/internal/platform/security"
	"businesscenter/internal/platform/settings"
	"businesscenter/migrations"
	"businesscenter/web"

	"github.com/gin-gonic/gin"
)

// StartupError is a failure before the server could start. Public is safe
// to show to visitors (it never contains secrets); Err has the details.
type StartupError struct {
	Public string
	Err    error
}

func (e *StartupError) Error() string {
	if e.Err != nil {
		return e.Public + " (" + e.Err.Error() + ")"
	}
	return e.Public
}

func (e *StartupError) Unwrap() error { return e.Err }

// Run starts the server and blocks until ctx is cancelled.
func Run(ctx context.Context, cfg config.Config) error {
	if config.Serverless() {
		var missing []string
		for name, v := range map[string]string{"JWT_SECRET": cfg.JWTSecret, "SECRET_KEY": cfg.SecretKey, "SIGNING_KEY": cfg.SigningKey, "DATABASE_URL": os.Getenv("DATABASE_URL")} {
			if v == "" {
				missing = append(missing, name)
			}
		}
		if len(missing) > 0 {
			slices.Sort(missing)
			return &StartupError{Public: fmt.Sprintf("Missing environment variables: %s. On Vercel the keys must come from environment variables (the disk is read-only and not kept) — add them in Project → Settings → Environment Variables, then redeploy.", strings.Join(missing, ", "))}
		}
	}
	db, err := database.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return &StartupError{Public: "Can't connect to the database — check DATABASE_URL (host, password, and ?sslmode=require for Neon).", Err: err}
	}
	defer db.Close()
	if err := database.Migrate(ctx, db, migrations.FS); err != nil {
		return &StartupError{Public: "Updating the database failed — see the server logs.", Err: err}
	}

	if cfg.JWTSecret == "" {
		b := make([]byte, 32)
		rand.Read(b)
		cfg.JWTSecret = base64.StdEncoding.EncodeToString(b)
		slog.Warn("JWT_SECRET not set — using a random secret; sessions end when the server restarts")
	}
	tokens := security.NewTokenManager(cfg.JWTSecret)

	// Every permission any module declares. Order = display order in the UI.
	catalog := authz.NewCatalog(
		authz.CorePermissions,
		licensing.Permissions,
		calls.Permissions,
		jobs.Permissions,
		tickets.Permissions,
		identity.Permissions,
	)

	// ---- modules ----
	sealer, created, err := security.LoadOrCreateSealer(cfg.SecretKey, cfg.SecretKeyFile)
	if err != nil {
		return err
	}
	if created {
		slog.Warn("generated a new secret key for stored credentials — back it up", "file", cfg.SecretKeyFile)
	}
	identityMod := identity.New(db, tokens, catalog, identity.Options{AllowRegistration: cfg.AllowRegistration, Sealer: sealer, Issuer: "天下 Business Center"})
	if err := identityMod.SeedAdmin(ctx, cfg.AdminUsername, cfg.AdminPassword); err != nil {
		return err
	}

	signer, created, err := keys.LoadOrCreateSigner(cfg.SigningKey, cfg.SigningKeyFile)
	if err != nil {
		return err
	}
	if created {
		slog.Warn("generated a new Ed25519 signing key — back it up; losing it means you cannot issue matching licenses", "file", cfg.SigningKeyFile)
	}
	licensingMod, err := licensing.New(ctx, db, signer)
	if err != nil {
		return err
	}
	slog.Info("signing key loaded", "kid", signer.KeyID)

	g, ms := cfg.Google, cfg.Microsoft
	callsMod, err := calls.New(ctx, db, calls.Options{
		AppURL:   cfg.AppURL,
		Sealer:   sealer,
		Settings: settings.New(db, sealer),
		Google: calls.GoogleConfig{
			ClientID: g.ClientID, ClientSecret: g.ClientSecret, RedirectURL: g.RedirectURL,
			AuthURL: g.AuthURL, TokenURL: g.TokenURL, APIURL: g.APIURL, UserInfoURL: g.UserInfoURL, RevokeURL: g.RevokeURL,
		},
		Microsoft: calls.MicrosoftConfig{
			ClientID: ms.ClientID, ClientSecret: ms.ClientSecret, RedirectURL: ms.RedirectURL, Tenant: ms.Tenant,
			AuthURL: ms.AuthURL, TokenURL: ms.TokenURL, GraphURL: ms.GraphURL,
		},
	})
	if err != nil {
		return err
	}

	jobsMod := jobs.New(db, jobsMail{callsMod}, cfg.AppURL)

	modules := []platform.Module{identityMod, licensingMod, callsMod, jobsMod, tickets.New(db)}

	// ---- http (Gin) ----
	httpx.TrustProxy = cfg.TrustProxy
	if os.Getenv(gin.EnvGinMode) == "" {
		gin.SetMode(gin.ReleaseMode)
	}
	engine := gin.New()
	engine.SetTrustedProxies(nil) // the client IP comes from httpx.ClientIP (TRUST_PROXY)
	engine.HandleMethodNotAllowed = true
	engine.Use(httpx.Recover(), httpx.LogRequests(), httpx.SecureHeaders())
	engine.GET("/healthz", func(c *gin.Context) { httpx.JSON(c.Writer, 200, map[string]string{"status": "ok"}) })
	router := httpx.NewRouter(engine, identityMod.Guard)
	for _, m := range modules {
		m.Routes(router)
		slog.Info("module loaded", "module", m.Name())
	}
	// uploaded images, by their unguessable id (see platform/images)
	router.Public("GET /api/images/{id}", images.New(db).Serve)
	// unknown API paths answer in JSON; everything else is the web app (it routes in the browser)
	// Gin presets 404/405 for unmatched paths; the web app sets its own status (200, or 404 for a missing file)
	webApp := web.Handler()
	spa := func(c *gin.Context) {
		c.Status(http.StatusOK)
		webApp.ServeHTTP(c.Writer, c.Request)
	}
	engine.NoRoute(func(c *gin.Context) {
		if strings.HasPrefix(c.Request.URL.Path, "/api/") {
			httpx.Error(c.Writer, 404, "no such endpoint")
			return
		}
		spa(c)
	})
	engine.NoMethod(func(c *gin.Context) {
		if !strings.HasPrefix(c.Request.URL.Path, "/api/") {
			spa(c)
			return
		}
		httpx.Error(c.Writer, 405, "method not allowed")
	})

	srv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           engine,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	errc := make(chan error, 1)
	go func() {
		slog.Info("listening", "addr", cfg.Addr)
		errc <- srv.ListenAndServe()
	}()

	select {
	case err := <-errc:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
		return nil
	case <-ctx.Done():
		slog.Info("shutting down")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(shutdownCtx)
	}
}

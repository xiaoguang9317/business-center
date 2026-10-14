// Package app is the composition root: it builds the platform services,
// constructs every module and serves them over HTTP.
//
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
	"slices"
	"strings"
	"time"

	"businesscenter/internal/modules/calls"
	"businesscenter/internal/modules/identity"
	"businesscenter/internal/modules/licensing"
	"businesscenter/internal/modules/licensing/keys"
	"businesscenter/internal/platform"
	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/config"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/security"
	"businesscenter/internal/platform/settings"
	"businesscenter/migrations"
	"businesscenter/web"
)

// Run starts the server and blocks until ctx is cancelled.
func Run(ctx context.Context, cfg config.Config) error {
	db, err := database.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer db.Close()
	if err := database.Migrate(ctx, db, migrations.FS); err != nil {
		return err
	}

	if config.Serverless() {
		var missing []string
		for name, v := range map[string]string{"JWT_SECRET": cfg.JWTSecret, "SECRET_KEY": cfg.SecretKey, "SIGNING_KEY": cfg.SigningKey} {
			if v == "" {
				missing = append(missing, name)
			}
		}
		if len(missing) > 0 {
			slices.Sort(missing)
			return fmt.Errorf("on Vercel the keys must come from environment variables (the disk is read-only and not kept); set %s — see README \"Backend on Vercel\"", strings.Join(missing, ", "))
		}
	}
	if cfg.JWTSecret == "" {
		b := make([]byte, 32)
		rand.Read(b)
		cfg.JWTSecret = base64.StdEncoding.EncodeToString(b)
		slog.Warn("JWT_SECRET not set — using a random secret; sessions end when the server restarts")
	}
	tokens := security.NewTokenManager(cfg.JWTSecret, cfg.JWTTTL)

	// Every permission any module declares. Order = display order in the UI.
	catalog := authz.NewCatalog(
		authz.CorePermissions,
		licensing.Permissions,
		calls.Permissions,
		identity.Permissions,
	)

	// ---- modules ----
	identityMod := identity.New(db, tokens, catalog, identity.Options{AllowRegistration: cfg.AllowRegistration})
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

	sealer, created, err := security.LoadOrCreateSealer(cfg.SecretKey, cfg.SecretKeyFile)
	if err != nil {
		return err
	}
	if created {
		slog.Warn("generated a new secret key for stored credentials — back it up", "file", cfg.SecretKeyFile)
	}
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

	modules := []platform.Module{identityMod, licensingMod, callsMod}

	// ---- http ----
	httpx.TrustProxy = cfg.TrustProxy
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { httpx.JSON(w, 200, map[string]string{"status": "ok"}) })
	router := httpx.NewRouter(mux, identityMod.Guard)
	for _, m := range modules {
		m.Routes(router)
		slog.Info("module loaded", "module", m.Name())
	}
	mux.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) { httpx.Error(w, 404, "no such endpoint") })
	mux.Handle("/", web.Handler())

	srv := &http.Server{
		Addr:              cfg.Addr,
		Handler:           httpx.Recover(httpx.LogRequests(httpx.SecureHeaders(mux))),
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

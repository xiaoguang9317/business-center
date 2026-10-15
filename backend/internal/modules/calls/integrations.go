package calls

import (
	"context"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"time"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/httpx"
)

// Google and Microsoft OAuth apps are saved in the database (encrypted) from
// the Integrations page. When nothing is saved, the .env values are used.

const (
	settingsGoogle    = "calls.google"
	settingsMicrosoft = "calls.microsoft"
)

// oauthApp is what an administrator saves for a provider.
type oauthApp struct {
	ClientID     string `json:"client_id"`
	ClientSecret string `json:"client_secret"`
	Tenant       string `json:"tenant,omitempty"` // Microsoft only
}

// oauthSource says where a provider's active configuration came from.
type oauthSource struct {
	From      string     // "database" | "env" | "none"
	UpdatedAt *time.Time // database only
	UpdatedBy string
}

func settingsKey(id string) string {
	if id == "microsoft" {
		return settingsMicrosoft
	}
	return settingsGoogle
}

// settingsCheckEvery is how often an instance looks for settings saved by another one.
const settingsCheckEvery = 15 * time.Second

// fresh makes sure the providers match the saved settings before h runs.
func (m *Module) fresh(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		m.refreshIfChanged(r.Context())
		h(w, r)
	}
}

// refreshIfChanged reloads the providers when the saved settings changed
// since this instance last loaded them (checked at most every 15 s).
func (m *Module) refreshIfChanged(ctx context.Context) {
	if m.settings == nil {
		return
	}
	m.freshMu.Lock()
	defer m.freshMu.Unlock()
	if time.Since(m.checkedAt) < settingsCheckEvery {
		return
	}
	v, err := m.settings.Versions(ctx, settingsGoogle, settingsMicrosoft)
	if err != nil {
		slog.Warn("check integration settings", "err", err)
		return
	}
	m.checkedAt = time.Now()
	m.mu.RLock()
	same := sameVersions(v, m.versions)
	m.mu.RUnlock()
	if same {
		return
	}
	if err := m.reload(ctx); err != nil {
		slog.Error("reload integrations", "err", err)
		return
	}
	slog.Info("integration settings reloaded (changed elsewhere)")
}

func sameVersions(a, b map[string]time.Time) bool {
	if len(a) != len(b) {
		return false
	}
	for k, t := range a {
		if u, ok := b[k]; !ok || !u.Equal(t) {
			return false
		}
	}
	return true
}

// reload builds the providers from the saved settings (or .env) and drops
// cached tokens, which belong to the previous client.
func (m *Module) reload(ctx context.Context) error {
	gcfg, mcfg := m.envGoogle, m.envMicrosoft
	sources := map[string]oauthSource{"google": envSource(gcfg.ClientID), "microsoft": envSource(mcfg.ClientID)}

	if m.settings != nil {
		var g oauthApp
		found, meta, err := m.settings.Load(ctx, settingsGoogle, &g)
		if err != nil {
			return err
		}
		if found {
			gcfg.ClientID, gcfg.ClientSecret = g.ClientID, g.ClientSecret
			at := meta.UpdatedAt
			sources["google"] = oauthSource{From: "database", UpdatedAt: &at, UpdatedBy: meta.UpdatedBy}
		}
		var ms oauthApp
		found, meta, err = m.settings.Load(ctx, settingsMicrosoft, &ms)
		if err != nil {
			return err
		}
		if found {
			mcfg.ClientID, mcfg.ClientSecret = ms.ClientID, ms.ClientSecret
			if ms.Tenant != "" {
				mcfg.Tenant = ms.Tenant
			}
			at := meta.UpdatedAt
			sources["microsoft"] = oauthSource{From: "database", UpdatedAt: &at, UpdatedBy: meta.UpdatedBy}
		}
	}

	var versions map[string]time.Time
	if m.settings != nil {
		versions, _ = m.settings.Versions(ctx, settingsGoogle, settingsMicrosoft)
	}
	g, ms := newGoogle(gcfg), newMicrosoft(mcfg)
	m.mu.Lock()
	m.google, m.microsoft, m.sources, m.tokens, m.versions = g, ms, sources, newTokens(), versions
	m.mu.Unlock()
	return nil
}

func envSource(clientID string) oauthSource {
	if clientID != "" {
		return oauthSource{From: "env"}
	}
	return oauthSource{From: "none"}
}

// secretHint shows the last characters of a secret so admins can tell which one is saved.
func secretHint(s string) string {
	if s == "" {
		return ""
	}
	if len(s) <= 8 {
		return "••••"
	}
	return "••••" + s[len(s)-4:]
}

type providerSettings struct {
	Source      string     `json:"source"` // database | env | none
	Enabled     bool       `json:"enabled"`
	ClientID    string     `json:"client_id"`
	SecretHint  string     `json:"secret_hint"`
	RedirectURL string     `json:"redirect_url"`
	Tenant      string     `json:"tenant,omitempty"`
	UpdatedAt   *time.Time `json:"updated_at"`
	UpdatedBy   string     `json:"updated_by"`
}

func (m *Module) settingsView() map[string]any {
	m.mu.RLock()
	defer m.mu.RUnlock()
	gs, ms := m.sources["google"], m.sources["microsoft"]
	return map[string]any{
		"app_url": m.appURL,
		"google": providerSettings{
			Source: gs.From, Enabled: m.google.Enabled(), ClientID: m.google.cfg.ClientID, SecretHint: secretHint(m.google.cfg.ClientSecret),
			RedirectURL: m.google.cfg.RedirectURL, UpdatedAt: gs.UpdatedAt, UpdatedBy: gs.UpdatedBy,
		},
		"microsoft": providerSettings{
			Source: ms.From, Enabled: m.microsoft.Enabled(), ClientID: m.microsoft.cfg.ClientID, SecretHint: secretHint(m.microsoft.cfg.ClientSecret),
			RedirectURL: m.microsoft.cfg.RedirectURL, Tenant: m.microsoft.cfg.Tenant, UpdatedAt: ms.UpdatedAt, UpdatedBy: ms.UpdatedBy,
		},
	}
}

func (m *Module) getSettings(w http.ResponseWriter, _ *http.Request) {
	httpx.JSON(w, 200, m.settingsView())
}

var (
	tenantPattern = regexp.MustCompile(`^[A-Za-z0-9.-]{1,100}$`)
	guidPattern   = regexp.MustCompile(`^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$`)
)

// saveSettings stores a provider's OAuth app. An empty client_secret keeps
// the secret currently in use, so the form never has to show it.
func (m *Module) saveSettings(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("provider")
	p, ok := m.provider(id)
	if !ok {
		httpx.Error(w, 404, "unknown provider")
		return
	}
	var in oauthApp
	if !httpx.Decode(w, r, &in) {
		return
	}
	in.ClientID = strings.TrimSpace(in.ClientID)
	in.ClientSecret = strings.TrimSpace(in.ClientSecret)
	in.Tenant = strings.TrimSpace(in.Tenant)
	if in.ClientID == "" || len(in.ClientID) > 300 || strings.ContainsAny(in.ClientID, " \t\r\n") {
		httpx.Error(w, 400, "client ID is required")
		return
	}
	if len(in.ClientSecret) > 500 {
		httpx.Error(w, 400, "client secret is too long")
		return
	}
	if in.ClientSecret == "" {
		in.ClientSecret = p.OAuth().ClientSecret
	}
	if in.ClientSecret == "" {
		httpx.Error(w, 400, "client secret is required")
		return
	}
	if id == "microsoft" {
		// the Application (client) ID is a GUID; a secret *value* (e.g. "Tlw8Q~…")
		// pasted here makes Microsoft answer "unauthorized_client"
		if !guidPattern.MatchString(in.ClientID) {
			httpx.Error(w, 400, "client ID must be the Application (client) ID from the app's Overview page (a GUID like 1b2c3d4e-…), not the client secret")
			return
		}
		if in.Tenant == "" {
			in.Tenant = "common"
		}
		if !tenantPattern.MatchString(in.Tenant) {
			httpx.Error(w, 400, "tenant must be common, organizations, consumers, a domain or a tenant ID")
			return
		}
	} else {
		in.Tenant = ""
	}
	user := authz.FromContext(r.Context())
	previous := p.OAuth().ClientID
	if err := m.settings.Save(r.Context(), settingsKey(id), in, &user.ID); err != nil {
		httpx.StoreError(w, err, "settings")
		return
	}
	if err := m.reload(r.Context()); err != nil {
		slog.Error("reload integrations", "err", err)
		httpx.Error(w, 500, "settings were saved but couldn't be applied")
		return
	}
	if previous != "" && previous != in.ClientID {
		// grants belong to the client that issued them
		m.store.MarkProviderStale(r.Context(), id, errClientChanged.Error())
	}
	slog.Info("integration settings saved", "provider", id, "by", user.Username)
	httpx.JSON(w, 200, m.settingsView())
}

// deleteSettings removes the saved app; the provider falls back to .env (or off).
func (m *Module) deleteSettings(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("provider")
	if _, ok := m.provider(id); !ok {
		httpx.Error(w, 404, "unknown provider")
		return
	}
	if err := m.settings.Delete(r.Context(), settingsKey(id)); err != nil {
		httpx.StoreError(w, err, "settings")
		return
	}
	if err := m.reload(r.Context()); err != nil {
		httpx.Error(w, 500, "settings were removed but couldn't be applied")
		return
	}
	slog.Info("integration settings removed", "provider", id, "by", authz.FromContext(r.Context()).Username)
	httpx.JSON(w, 200, m.settingsView())
}

// Package calls is the Call Manager module: people connect their Google or
// Microsoft (Outlook) calendars read-only via OAuth, optionally with
// read-only mail (Gmail, Outlook), or connect any mailbox over IMAP;
// interviews are managed in Business Center and shown on a combined
// schedule next to everyone's events.
package calls

import (
	"context"
	"log/slog"
	"strings"
	"sync"
	"time"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/security"
	"businesscenter/internal/platform/settings"
)

const (
	PermView        = "calls.view"
	PermManage      = "calls.manage"
	PermConnections = "calls.connections"
	PermMail        = "calls.mail"
	PermSettings    = "calls.settings"
)

// Permissions declared by this module.
var Permissions = []authz.Permission{
	{Key: PermView, Group: "Call Manager", Label: "View schedule", Description: "See the combined calendar schedule and interviews."},
	{Key: PermManage, Group: "Call Manager", Label: "Manage interviews", Description: "Add, edit, reschedule and delete interviews."},
	{Key: PermConnections, Group: "Call Manager", Label: "Manage calendars and mailboxes", Description: "Invite people to connect their Google or Outlook calendar and mailbox, add IMAP mailboxes, and disconnect them."},
	{Key: PermMail, Group: "Call Manager", Label: "Read connected mailboxes", Description: "Read the Gmail, Outlook or IMAP mailboxes people shared (read-only)."},
	{Key: PermSettings, Group: "Call Manager", Label: "Manage integrations", Description: "Set up Google and Microsoft sign-in (OAuth client ID and secret)."},
}

type Options struct {
	// Google and Microsoft from the environment: the fallback when nothing
	// is saved in the database, and the endpoints (overridable in tests).
	Google    GoogleConfig
	Microsoft MicrosoftConfig
	// AppURL is where the UI is served (e.g. http://localhost:8080); used in
	// invite links and to return people after signing in with a provider.
	AppURL string
	// Sealer encrypts refresh tokens, IMAP logins and invite tokens at rest.
	Sealer *security.Sealer
	// Settings holds the OAuth apps saved from the UI.
	Settings *settings.Store
}

type Module struct {
	store    *Store
	settings *settings.Store
	appURL   string
	sealer   *security.Sealer
	limit    *httpx.Limiter

	envGoogle    GoogleConfig
	envMicrosoft MicrosoftConfig

	// rebuilt by reload when the integration settings change
	mu        sync.RWMutex
	google    *google
	microsoft *microsoft
	sources   map[string]oauthSource
	tokens    *tokens

	versions map[string]time.Time // saved-settings timestamps this config was built from

	// on Vercel several instances run at once: each re-checks the saved
	// settings now and then so a change made on one reaches all of them
	freshMu   sync.Mutex
	checkedAt time.Time
}

func New(ctx context.Context, db *database.DB, opt Options) (*Module, error) {
	m := &Module{
		store:        NewStore(db),
		settings:     opt.Settings,
		appURL:       strings.TrimRight(opt.AppURL, "/"),
		sealer:       opt.Sealer,
		limit:        httpx.NewLimiter(30, time.Minute),
		envGoogle:    opt.Google,
		envMicrosoft: opt.Microsoft,
	}
	if err := m.reload(ctx); err != nil {
		return nil, err
	}
	for _, id := range []string{"google", "microsoft"} {
		if src := m.sources[id].From; src == "none" {
			slog.Info("sign-in not set up — add it under Call Manager → Integrations", "provider", id)
		} else {
			slog.Info("sign-in configured", "provider", id, "from", src)
		}
	}
	return m, nil
}

func (m *Module) Name() string { return "calls" }

// provider returns the current OAuth provider by id ("google", "microsoft").
func (m *Module) provider(id string) (provider, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	switch id {
	case "google":
		return m.google, true
	case "microsoft":
		return m.microsoft, true
	}
	return nil, false
}

func (m *Module) gmail() *google {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.google
}

func (m *Module) outlook() *microsoft {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.microsoft
}

func (m *Module) tok() *tokens {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.tokens
}

// providerStatus tells the UI which sign-in buttons to offer.
func (m *Module) providerStatus() map[string]bool {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return map[string]bool{"google": m.google.Enabled(), "microsoft": m.microsoft.Enabled()}
}

// anyProvider reports whether at least one calendar provider is configured.
func (m *Module) anyProvider() bool {
	for _, on := range m.providerStatus() {
		if on {
			return true
		}
	}
	return false
}

func (m *Module) Routes(r *httpx.Router) {
	// public: the connect page, the OAuth round trips and IMAP sign-in from an invite
	r.Public("GET /api/calls/connect/{token}", m.fresh(m.inviteInfo))
	r.Public("POST /api/calls/connect/{token}/imap", m.fresh(m.inviteIMAP))
	r.Public("GET /api/calls/oauth/start", m.fresh(m.oauthStart))
	r.Public("GET /api/calls/oauth/callback", m.fresh(m.oauthCallback("google")))
	r.Public("GET /api/calls/oauth/microsoft/callback", m.fresh(m.oauthCallback("microsoft")))

	r.Private("GET /api/calls/config", m.fresh(m.config), PermView, PermConnections, PermMail, PermSettings)
	r.Private("GET /api/calls/stats", m.fresh(m.stats), PermView)
	r.Private("GET /api/calls/schedule", m.fresh(m.schedule), PermView)
	r.Private("GET /api/calls/conflicts", m.fresh(m.conflicts), PermView)

	r.Private("GET /api/calls/settings", m.fresh(m.getSettings), PermSettings)
	r.Private("PUT /api/calls/settings/{provider}", m.fresh(m.saveSettings), PermSettings)
	r.Private("DELETE /api/calls/settings/{provider}", m.fresh(m.deleteSettings), PermSettings)

	r.Private("GET /api/calls/connections", m.fresh(m.listConnections), PermView, PermManage, PermConnections, PermMail)
	r.Private("POST /api/calls/connections/self", m.fresh(m.connectSelf), PermConnections)
	r.Private("POST /api/calls/connections/imap", m.fresh(m.addIMAP), PermConnections)
	r.Private("PATCH /api/calls/connections/{id}", m.fresh(m.updateConnection), PermConnections)
	r.Private("PUT /api/calls/connections/{id}/photo", m.setConnectionPhoto, PermConnections)
	r.Private("DELETE /api/calls/connections/{id}/photo", m.clearConnectionPhoto, PermConnections)
	r.Private("DELETE /api/calls/connections/{id}", m.fresh(m.deleteConnection), PermConnections)
	r.Private("GET /api/calls/invites", m.fresh(m.listInvites), PermConnections)
	r.Private("POST /api/calls/invites", m.fresh(m.createInvite), PermConnections)
	r.Private("DELETE /api/calls/invites/{id}", m.fresh(m.deleteInvite), PermConnections)

	r.Private("GET /api/calls/connections/{id}/mail", m.fresh(m.listMail), PermMail)
	r.Private("GET /api/calls/connections/{id}/mail/{msg}", m.fresh(m.getMail), PermMail)

	r.Private("GET /api/calls/interviews", m.fresh(m.listInterviews), PermView)
	r.Private("POST /api/calls/interviews", m.fresh(m.createInterview), PermManage)
	r.Private("GET /api/calls/interviews/{id}", m.fresh(m.getInterview), PermView)
	r.Private("PATCH /api/calls/interviews/{id}", m.fresh(m.updateInterview), PermManage)
	r.Private("DELETE /api/calls/interviews/{id}", m.fresh(m.deleteInterview), PermManage)
}

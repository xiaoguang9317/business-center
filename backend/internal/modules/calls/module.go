// Package calls is the Call Manager module: people connect their Google or
// Microsoft (Outlook) calendars read-only via OAuth, optionally with
// read-only Gmail; interviews are managed in Business Center and shown on a
// combined schedule next to everyone's events.
package calls

import (
	"strings"
	"time"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/security"
)

const (
	PermView        = "calls.view"
	PermManage      = "calls.manage"
	PermConnections = "calls.connections"
	PermMail        = "calls.mail"
)

// Permissions declared by this module.
var Permissions = []authz.Permission{
	{Key: PermView, Group: "Call Manager", Label: "View schedule", Description: "See the combined calendar schedule and interviews."},
	{Key: PermManage, Group: "Call Manager", Label: "Manage interviews", Description: "Add, edit, reschedule and delete interviews."},
	{Key: PermConnections, Group: "Call Manager", Label: "Manage calendars", Description: "Invite people to connect their Google or Outlook calendar (and Gmail), and disconnect them."},
	{Key: PermMail, Group: "Call Manager", Label: "Read connected mailboxes", Description: "Read the Gmail of people who granted mail access (read-only)."},
}

type Options struct {
	Google    GoogleConfig
	Microsoft MicrosoftConfig
	// AppURL is where the UI is served (e.g. http://localhost:8080); used in
	// invite links and to return people after signing in with a provider.
	AppURL string
	// Sealer encrypts refresh tokens and invite tokens at rest.
	Sealer *security.Sealer
}

type Module struct {
	store     *Store
	google    *google
	providers map[string]provider
	tokens    *tokens
	appURL    string
	sealer    *security.Sealer
	limit     *httpx.Limiter
}

func New(db *database.DB, opt Options) *Module {
	g := newGoogle(opt.Google)
	ms := newMicrosoft(opt.Microsoft)
	return &Module{
		store:     NewStore(db),
		google:    g,
		providers: map[string]provider{g.ID(): g, ms.ID(): ms},
		tokens:    newTokens(),
		appURL:    strings.TrimRight(opt.AppURL, "/"),
		sealer:    opt.Sealer,
		limit:     httpx.NewLimiter(30, time.Minute),
	}
}

func (m *Module) Name() string { return "calls" }

// anyProvider reports whether at least one calendar provider is configured.
func (m *Module) anyProvider() bool {
	for _, p := range m.providers {
		if p.Enabled() {
			return true
		}
	}
	return false
}

func (m *Module) Routes(r *httpx.Router) {
	// public: the connect page and the OAuth round trips
	r.Public("GET /api/calls/connect/{token}", m.inviteInfo)
	r.Public("GET /api/calls/oauth/start", m.oauthStart)
	r.Public("GET /api/calls/oauth/callback", m.oauthCallback("google"))
	r.Public("GET /api/calls/oauth/microsoft/callback", m.oauthCallback("microsoft"))

	r.Private("GET /api/calls/config", m.config, PermView, PermConnections)
	r.Private("GET /api/calls/stats", m.stats, PermView)
	r.Private("GET /api/calls/schedule", m.schedule, PermView)
	r.Private("GET /api/calls/conflicts", m.conflicts, PermView)

	r.Private("GET /api/calls/connections", m.listConnections, PermView, PermManage, PermConnections, PermMail)
	r.Private("POST /api/calls/connections/self", m.connectSelf, PermConnections)
	r.Private("PATCH /api/calls/connections/{id}", m.updateConnection, PermConnections)
	r.Private("DELETE /api/calls/connections/{id}", m.deleteConnection, PermConnections)
	r.Private("GET /api/calls/invites", m.listInvites, PermConnections)
	r.Private("POST /api/calls/invites", m.createInvite, PermConnections)
	r.Private("DELETE /api/calls/invites/{id}", m.deleteInvite, PermConnections)

	r.Private("GET /api/calls/connections/{id}/mail", m.listMail, PermMail)
	r.Private("GET /api/calls/connections/{id}/mail/{msg}", m.getMail, PermMail)

	r.Private("GET /api/calls/interviews", m.listInterviews, PermView)
	r.Private("POST /api/calls/interviews", m.createInterview, PermManage)
	r.Private("GET /api/calls/interviews/{id}", m.getInterview, PermView)
	r.Private("PATCH /api/calls/interviews/{id}", m.updateInterview, PermManage)
	r.Private("DELETE /api/calls/interviews/{id}", m.deleteInterview, PermManage)
}

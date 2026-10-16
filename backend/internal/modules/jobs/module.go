// Package jobs is the Job Applications module: candidate profiles (name,
// location, target role) with their mailboxes, applications captured by the
// 天下 Job Tracker browser extension (the job page URL) or added by hand,
// stages set by hand, and a monitoring dashboard.
//
// Mailboxes come from the Call Manager through the MailSource interface,
// which the app wires up — the modules don't import each other.
package jobs

import (
	"context"
	"time"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
)

const (
	PermView   = "jobs.view"
	PermManage = "jobs.manage"
)

// Permissions declared by this module.
var Permissions = []authz.Permission{
	{Key: PermView, Group: "Job Applications", Label: "View applications", Description: "See profiles, applications and the monitoring dashboard."},
	{Key: PermManage, Group: "Job Applications", Label: "Manage profiles and applications", Description: "Create and edit profiles, link their mailboxes, create browser-extension keys, and add or update applications."},
}

// Mailbox is a connected mailbox (from the Call Manager).
type Mailbox struct {
	ID, Person, Email, Provider, Status string
}

// MailSource lists the connected mailboxes.
type MailSource interface {
	Mailboxes(ctx context.Context) ([]Mailbox, error)
}

type Module struct {
	store  *Store
	mail   MailSource
	appURL string
	limit  *httpx.Limiter
}

func New(db *database.DB, mail MailSource, appURL string) *Module {
	return &Module{store: NewStore(db), mail: mail, appURL: appURL, limit: httpx.NewLimiter(120, time.Minute)}
}

func (m *Module) Name() string { return "jobs" }

func (m *Module) Routes(r *httpx.Router) {
	// the browser extension (authenticated with a profile's extension key)
	r.Public("POST /api/jobs/capture", m.capture)
	r.Public("GET /api/jobs/capture/me", m.captureMe)

	r.Private("GET /api/jobs/stats", m.stats, PermView)
	r.Private("GET /api/jobs/stats/hourly", m.hourly, PermView)

	r.Private("GET /api/jobs/mailboxes", m.listMailboxes, PermManage)
	r.Private("GET /api/jobs/profiles", m.listProfiles, PermView)
	r.Private("POST /api/jobs/profiles", m.createProfile, PermManage)
	r.Private("PATCH /api/jobs/profiles/{id}", m.updateProfile, PermManage)
	r.Private("DELETE /api/jobs/profiles/{id}", m.deleteProfile, PermManage)
	r.Private("POST /api/jobs/profiles/{id}/extension-key", m.createExtKey, PermManage)
	r.Private("DELETE /api/jobs/profiles/{id}/extension-key", m.deleteExtKey, PermManage)

	r.Private("GET /api/jobs/applications", m.listApplications, PermView)
	r.Private("POST /api/jobs/applications", m.createApplication, PermManage)
	r.Private("PATCH /api/jobs/applications/{id}", m.updateApplication, PermManage)
	r.Private("GET /api/jobs/applications/{id}/history", m.applicationHistory, PermView)
	r.Private("DELETE /api/jobs/applications/{id}", m.deleteApplication, PermManage)
}

// Package jobs is the Job Applications module: candidate profiles (name,
// location, target role) with their own mailboxes, applications found in
// those mailboxes automatically (confirmations, interviews, rejections,
// offers) or added by hand, and a monitoring dashboard.
//
// Mail is read through the MailSource interface, which the app wires to
// the Call Manager's connected mailboxes — the modules don't import each other.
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
	{Key: PermManage, Group: "Job Applications", Label: "Manage profiles and applications", Description: "Create and edit profiles, link their mailboxes, and add or correct applications."},
}

// Mailbox is a connected mailbox (from the Call Manager).
type Mailbox struct {
	ID, Person, Email, Provider, Status string
}

// Mail is one message found by a search.
type Mail struct {
	ID, From, Subject, Snippet string
	Date                       time.Time
}

// MailSource reads the connected mailboxes.
type MailSource interface {
	Mailboxes(ctx context.Context) ([]Mailbox, error)
	// SearchSubjects finds messages whose subject contains any of words,
	// received since the given day, newest first.
	SearchSubjects(ctx context.Context, mailboxID string, words []string, since time.Time, page string, limit int) ([]Mail, string, error)
}

type Module struct {
	store *Store
	mail  MailSource
}

func New(db *database.DB, mail MailSource) *Module {
	return &Module{store: NewStore(db), mail: mail}
}

func (m *Module) Name() string { return "jobs" }

func (m *Module) Routes(r *httpx.Router) {
	r.Private("GET /api/jobs/stats", m.stats, PermView)
	r.Private("POST /api/jobs/sync", m.sync, PermView, PermManage)

	r.Private("GET /api/jobs/mailboxes", m.listMailboxes, PermManage)
	r.Private("GET /api/jobs/profiles", m.listProfiles, PermView)
	r.Private("POST /api/jobs/profiles", m.createProfile, PermManage)
	r.Private("PATCH /api/jobs/profiles/{id}", m.updateProfile, PermManage)
	r.Private("DELETE /api/jobs/profiles/{id}", m.deleteProfile, PermManage)

	r.Private("GET /api/jobs/applications", m.listApplications, PermView)
	r.Private("POST /api/jobs/applications", m.createApplication, PermManage)
	r.Private("PATCH /api/jobs/applications/{id}", m.updateApplication, PermManage)
	r.Private("DELETE /api/jobs/applications/{id}", m.deleteApplication, PermManage)
}

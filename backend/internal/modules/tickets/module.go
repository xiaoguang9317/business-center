// Package tickets is the Ticket Management module: each user's own tickets
// (tasks and goals) planned per day, week, month or year, moved from To do
// through In progress to Done, with unfinished ones carried over to the next
// period.
//
// Everything is per user: a signed-in user only ever sees their own tickets.
package tickets

import (
	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/images"
)

const PermManage = "tickets.manage"

// Permissions declared by this module.
var Permissions = []authz.Permission{
	{Key: PermManage, Group: "Ticket Management", Label: "Use tickets", Description: "Plan daily, weekly, monthly and yearly tickets and move them to done — always only one's own."},
}

type Module struct {
	store  *Store
	images *images.Store
}

func New(db *database.DB) *Module { return &Module{store: NewStore(db), images: images.New(db)} }

func (m *Module) Name() string { return "tickets" }

func (m *Module) Routes(r *httpx.Router) {
	r.Private("GET /api/tickets", m.list, PermManage)
	r.Private("GET /api/tickets/summary", m.summary, PermManage)
	r.Private("GET /api/tickets/tags", m.tags, PermManage)
	r.Private("POST /api/tickets", m.create, PermManage)
	r.Private("POST /api/tickets/carry-over", m.carryOver, PermManage)
	r.Private("PATCH /api/tickets/{id}", m.update, PermManage)
	r.Private("DELETE /api/tickets/{id}", m.remove, PermManage)
	r.Private("POST /api/tickets/{id}/images", m.addImage, PermManage)
	r.Private("DELETE /api/tickets/{id}/images/{image}", m.removeImage, PermManage)
}

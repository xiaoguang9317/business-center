// Package timetrack is the Time Management module: each user's own
// categories (learning, job hunting, …, with an optional daily goal), a
// start/stop timer and time entries added or corrected by hand. The UI
// builds the daily and per-category reports from the entries.
//
// Everything is per user: a signed-in user only ever sees their own data.
package timetrack

import (
	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
)

const PermTrack = "time.track"

// Permissions declared by this module.
var Permissions = []authz.Permission{
	{Key: PermTrack, Group: "Time Management", Label: "Track time", Description: "Use the timer, add and edit time entries, manage categories and see reports — always only one's own."},
}

type Module struct{ store *Store }

func New(db *database.DB) *Module { return &Module{store: NewStore(db)} }

func (m *Module) Name() string { return "time" }

func (m *Module) Routes(r *httpx.Router) {
	r.Private("GET /api/time/categories", m.listCategories, PermTrack)
	r.Private("POST /api/time/categories", m.createCategory, PermTrack)
	r.Private("POST /api/time/categories/order", m.reorderCategories, PermTrack)
	r.Private("PATCH /api/time/categories/{id}", m.updateCategory, PermTrack)
	r.Private("DELETE /api/time/categories/{id}", m.deleteCategory, PermTrack)

	r.Private("GET /api/time/timer", m.getTimer, PermTrack)
	r.Private("POST /api/time/timer/start", m.startTimer, PermTrack)
	r.Private("POST /api/time/timer/stop", m.stopTimer, PermTrack)

	r.Private("GET /api/time/entries", m.listEntries, PermTrack)
	r.Private("POST /api/time/entries", m.createEntry, PermTrack)
	r.Private("PATCH /api/time/entries/{id}", m.updateEntry, PermTrack)
	r.Private("DELETE /api/time/entries/{id}", m.deleteEntry, PermTrack)
}

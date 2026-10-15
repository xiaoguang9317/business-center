package timetrack

import (
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
)

const (
	maxNameLen  = 60
	maxNoteLen  = 500
	maxEntry    = 24 * time.Hour       // one entry covers at most a day
	maxRange    = 400 * 24 * time.Hour // the longest list the reports ask for
	colorSlots  = 8
	maxCategory = 100
)

var iconPattern = regexp.MustCompile(`^[a-z][a-z0-9-]{0,39}$`)

func userID(r *http.Request) string { return authz.FromContext(r.Context()).ID }

// ---------- categories ----------

func (m *Module) listCategories(w http.ResponseWriter, r *http.Request) {
	uid := userID(r)
	lang := "en"
	if strings.HasPrefix(r.URL.Query().Get("lang"), "zh") {
		lang = "zh"
	}
	if err := m.store.Seed(r.Context(), uid, lang); err != nil {
		httpx.StoreError(w, err, "categories")
		return
	}
	cs, err := m.store.Categories(r.Context(), uid)
	if err != nil {
		httpx.StoreError(w, err, "categories")
		return
	}
	httpx.JSON(w, 200, cs)
}

func readCategory(w http.ResponseWriter, r *http.Request) (CategoryInput, bool) {
	var in CategoryInput
	if !httpx.Decode(w, r, &in) {
		return in, false
	}
	in.Name = strings.Join(strings.Fields(in.Name), " ")
	switch {
	case in.Name == "":
		httpx.Error(w, 400, "name is required")
	case utf8.RuneCountInString(in.Name) > maxNameLen:
		httpx.Error(w, 400, "name is too long")
	case !iconPattern.MatchString(in.Icon):
		httpx.Error(w, 400, "unknown icon")
	case in.Color < 0 || in.Color >= colorSlots:
		httpx.Error(w, 400, "unknown color")
	case in.DailyGoalMinutes < 0 || in.DailyGoalMinutes > 24*60:
		httpx.Error(w, 400, "the daily goal must be between 0 and 24 hours")
	default:
		return in, true
	}
	return in, false
}

func categoryError(w http.ResponseWriter, err error) {
	if errors.Is(err, database.ErrConflict) {
		httpx.Error(w, 409, "you already have a category with that name")
		return
	}
	httpx.StoreError(w, err, "category")
}

func (m *Module) createCategory(w http.ResponseWriter, r *http.Request) {
	in, ok := readCategory(w, r)
	if !ok {
		return
	}
	uid := userID(r)
	if cs, err := m.store.Categories(r.Context(), uid); err == nil && len(cs) >= maxCategory {
		httpx.Error(w, 400, "that's the most categories you can have — archive or delete one first")
		return
	}
	id, err := m.store.CreateCategory(r.Context(), uid, in)
	if err != nil {
		categoryError(w, err)
		return
	}
	m.categoryJSON(w, r, 201, id)
}

func (m *Module) updateCategory(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "category not found")
		return
	}
	in, ok := readCategory(w, r)
	if !ok {
		return
	}
	if err := m.store.UpdateCategory(r.Context(), userID(r), id, in); err != nil {
		categoryError(w, err)
		return
	}
	m.categoryJSON(w, r, 200, id)
}

func (m *Module) categoryJSON(w http.ResponseWriter, r *http.Request, code int, id string) {
	c, err := m.store.Category(r.Context(), userID(r), id)
	if err != nil {
		httpx.StoreError(w, err, "category")
		return
	}
	httpx.JSON(w, code, c)
}

func (m *Module) reorderCategories(w http.ResponseWriter, r *http.Request) {
	var in struct {
		IDs []string `json:"ids"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	if len(in.IDs) > maxCategory {
		httpx.Error(w, 400, "too many categories")
		return
	}
	for _, id := range in.IDs {
		if !httpx.ValidUUID(id) {
			httpx.Error(w, 400, "unknown category")
			return
		}
	}
	if err := m.store.ReorderCategories(r.Context(), userID(r), in.IDs); err != nil {
		httpx.StoreError(w, err, "categories")
		return
	}
	httpx.NoContent(w)
}

func (m *Module) deleteCategory(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "category not found")
		return
	}
	if err := m.store.DeleteCategory(r.Context(), userID(r), id); err != nil {
		httpx.StoreError(w, err, "category")
		return
	}
	httpx.NoContent(w)
}

// ---------- timer ----------

func (m *Module) getTimer(w http.ResponseWriter, r *http.Request) {
	e, err := m.store.Running(r.Context(), userID(r))
	if err != nil {
		httpx.StoreError(w, err, "timer")
		return
	}
	httpx.JSON(w, 200, map[string]any{"running": e})
}

func entryError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ErrArchived):
		httpx.Error(w, 400, "that category is archived — restore it first")
	case errors.Is(err, ErrNeedsEnd):
		httpx.Error(w, 400, "the end time is required")
	case errors.Is(err, database.ErrConflict):
		httpx.Error(w, 409, "a timer is already running")
	case errors.Is(err, database.ErrNotFound):
		httpx.Error(w, 404, "category or entry not found")
	default:
		httpx.StoreError(w, err, "time entry")
	}
}

func (m *Module) startTimer(w http.ResponseWriter, r *http.Request) {
	var in struct {
		CategoryID string `json:"category_id"`
		Note       string `json:"note"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	in.Note = strings.TrimSpace(in.Note)
	if !httpx.ValidUUID(in.CategoryID) {
		httpx.Error(w, 400, "pick a category")
		return
	}
	if utf8.RuneCountInString(in.Note) > maxNoteLen {
		httpx.Error(w, 400, "the note is too long")
		return
	}
	e, err := m.store.Start(r.Context(), userID(r), in.CategoryID, in.Note)
	if err != nil {
		entryError(w, err)
		return
	}
	httpx.JSON(w, 201, map[string]any{"running": e})
}

func (m *Module) stopTimer(w http.ResponseWriter, r *http.Request) {
	e, err := m.store.Stop(r.Context(), userID(r))
	if err != nil {
		httpx.StoreError(w, err, "timer")
		return
	}
	httpx.JSON(w, 200, map[string]any{"stopped": e})
}

// ---------- entries ----------

// listEntries: ?from=&to= are RFC 3339 instants (the UI sends local midnights).
func (m *Module) listEntries(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	from, err1 := time.Parse(time.RFC3339, q.Get("from"))
	to, err2 := time.Parse(time.RFC3339, q.Get("to"))
	if err1 != nil || err2 != nil {
		httpx.Error(w, 400, "from and to must be RFC 3339 times")
		return
	}
	if !to.After(from) || to.Sub(from) > maxRange {
		httpx.Error(w, 400, "the range must be positive and at most 400 days")
		return
	}
	es, err := m.store.Entries(r.Context(), userID(r), from, to)
	if err != nil {
		httpx.StoreError(w, err, "time entries")
		return
	}
	httpx.JSON(w, 200, es)
}

func readEntry(w http.ResponseWriter, r *http.Request, isNew bool) (EntryInput, bool) {
	var in EntryInput
	if !httpx.Decode(w, r, &in) {
		return in, false
	}
	in.Note = strings.TrimSpace(in.Note)
	now := time.Now()
	switch {
	case !httpx.ValidUUID(in.CategoryID):
		httpx.Error(w, 400, "pick a category")
	case in.StartedAt.IsZero():
		httpx.Error(w, 400, "the start time is required")
	case in.StartedAt.After(now.Add(time.Minute)):
		httpx.Error(w, 400, "the start time is in the future")
	case isNew && in.EndedAt == nil:
		httpx.Error(w, 400, "the end time is required")
	case in.EndedAt != nil && !in.EndedAt.After(in.StartedAt):
		httpx.Error(w, 400, "the end time must be after the start time")
	case in.EndedAt != nil && in.EndedAt.After(now.Add(time.Minute)):
		httpx.Error(w, 400, "the end time is in the future")
	case in.EndedAt != nil && in.EndedAt.Sub(in.StartedAt) > maxEntry:
		httpx.Error(w, 400, "an entry can be at most 24 hours — split it into several")
	case utf8.RuneCountInString(in.Note) > maxNoteLen:
		httpx.Error(w, 400, "the note is too long")
	default:
		return in, true
	}
	return in, false
}

func (m *Module) createEntry(w http.ResponseWriter, r *http.Request) {
	in, ok := readEntry(w, r, true)
	if !ok {
		return
	}
	e, err := m.store.SaveEntry(r.Context(), userID(r), "", in)
	if err != nil {
		entryError(w, err)
		return
	}
	httpx.JSON(w, 201, e)
}

func (m *Module) updateEntry(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "time entry not found")
		return
	}
	in, ok := readEntry(w, r, false)
	if !ok {
		return
	}
	e, err := m.store.SaveEntry(r.Context(), userID(r), id, in)
	if err != nil {
		entryError(w, err)
		return
	}
	httpx.JSON(w, 200, e)
}

func (m *Module) deleteEntry(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "time entry not found")
		return
	}
	if err := m.store.DeleteEntry(r.Context(), userID(r), id); err != nil {
		httpx.StoreError(w, err, "time entry")
		return
	}
	httpx.NoContent(w)
}

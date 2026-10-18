package tickets

import (
	"errors"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/images"
)

const (
	maxTitle = 200
	maxNotes = 4000
	maxTag   = 40
	// per period, so a runaway script can't fill the table
	maxPerPeriod = 300
)

var (
	statuses   = map[string]bool{"todo": true, "doing": true, "done": true}
	priorities = map[string]bool{"low": true, "medium": true, "high": true}
)

func userID(r *http.Request) string { return authz.FromContext(r.Context()).ID }

// periodParams reads ?period=&start= (any date in the period; it is aligned).
func periodParams(w http.ResponseWriter, period, date string) (string, time.Time, bool) {
	if !validPeriod(period) {
		httpx.Error(w, 400, "period must be day, week, month or year")
		return "", time.Time{}, false
	}
	d, err := time.Parse(time.DateOnly, date)
	if err != nil {
		httpx.Error(w, 400, "start must be a date (YYYY-MM-DD)")
		return "", time.Time{}, false
	}
	return period, startOf(period, d), true
}

func (m *Module) list(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	period, start, ok := periodParams(w, q.Get("period"), q.Get("start"))
	if !ok {
		return
	}
	ts, err := m.store.List(r.Context(), userID(r), period, start)
	if err != nil {
		httpx.StoreError(w, err, "tickets")
		return
	}
	httpx.JSON(w, 200, map[string]any{"period": period, "start": start.Format(time.DateOnly), "tickets": ts})
}

// summary counts the current day, week, month and year (from ?today=, the
// viewer's local date) and the unfinished tickets of each previous period.
func (m *Module) summary(w http.ResponseWriter, r *http.Request) {
	today, err := time.Parse(time.DateOnly, r.URL.Query().Get("today"))
	if err != nil {
		httpx.Error(w, 400, "today must be a date (YYYY-MM-DD)")
		return
	}
	out := map[string]any{}
	for _, p := range periods {
		start := startOf(p, today)
		cur, err := m.store.Count(r.Context(), userID(r), p, start)
		if err != nil {
			httpx.StoreError(w, err, "tickets")
			return
		}
		prev, err := m.store.Count(r.Context(), userID(r), p, shift(p, start, -1))
		if err != nil {
			httpx.StoreError(w, err, "tickets")
			return
		}
		out[p] = map[string]any{"start": cur.Start, "total": cur.Total, "doing": cur.Doing, "done": cur.Done, "previous_open": prev.Total - prev.Done}
	}
	httpx.JSON(w, 200, out)
}

func (m *Module) tags(w http.ResponseWriter, r *http.Request) {
	tags, err := m.store.Tags(r.Context(), userID(r))
	if err != nil {
		httpx.StoreError(w, err, "tags")
		return
	}
	httpx.JSON(w, 200, tags)
}

func readInput(w http.ResponseWriter, r *http.Request) (Input, bool) {
	var in Input
	if !httpx.Decode(w, r, &in) {
		return in, false
	}
	period, start, ok := periodParams(w, in.Period, in.PeriodStart)
	if !ok {
		return in, false
	}
	in.Period, in.start = period, start
	in.Title = strings.Join(strings.Fields(in.Title), " ")
	in.Notes = strings.TrimSpace(in.Notes)
	in.Tag = strings.Join(strings.Fields(in.Tag), " ")
	if in.Status == "" {
		in.Status = "todo"
	}
	if in.Priority == "" {
		in.Priority = "medium"
	}
	switch {
	case in.Title == "":
		httpx.Error(w, 400, "title is required")
	case utf8.RuneCountInString(in.Title) > maxTitle:
		httpx.Error(w, 400, "the title is too long")
	case utf8.RuneCountInString(in.Notes) > maxNotes:
		httpx.Error(w, 400, "the notes are too long")
	case utf8.RuneCountInString(in.Tag) > maxTag:
		httpx.Error(w, 400, "the tag is too long")
	case !statuses[in.Status]:
		httpx.Error(w, 400, "status must be todo, doing or done")
	case !priorities[in.Priority]:
		httpx.Error(w, 400, "priority must be low, medium or high")
	default:
		return in, true
	}
	return in, false
}

func (m *Module) full(w http.ResponseWriter, r *http.Request, in Input) bool {
	c, err := m.store.Count(r.Context(), userID(r), in.Period, in.start)
	if err != nil {
		httpx.StoreError(w, err, "tickets")
		return true
	}
	if c.Total >= maxPerPeriod {
		httpx.Error(w, 400, "that period already has the most tickets it can hold")
		return true
	}
	return false
}

func (m *Module) create(w http.ResponseWriter, r *http.Request) {
	in, ok := readInput(w, r)
	if !ok || m.full(w, r, in) {
		return
	}
	t, err := m.store.Create(r.Context(), userID(r), in)
	if err != nil {
		httpx.StoreError(w, err, "ticket")
		return
	}
	httpx.JSON(w, 201, t)
}

func (m *Module) update(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "ticket not found")
		return
	}
	in, ok := readInput(w, r)
	if !ok {
		return
	}
	cur, err := m.store.Get(r.Context(), userID(r), id)
	if err != nil {
		httpx.StoreError(w, err, "ticket")
		return
	}
	if (cur.Period != in.Period || cur.PeriodStart != in.start.Format(time.DateOnly)) && m.full(w, r, in) {
		return
	}
	t, err := m.store.Update(r.Context(), userID(r), id, in)
	if err != nil {
		httpx.StoreError(w, err, "ticket")
		return
	}
	httpx.JSON(w, 200, t)
}

func (m *Module) remove(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "ticket not found")
		return
	}
	t, _ := m.store.Get(r.Context(), userID(r), id)
	if err := m.store.Delete(r.Context(), userID(r), id); err != nil {
		httpx.StoreError(w, err, "ticket")
		return
	}
	m.images.Delete(r.Context(), t.ImageIDs...)
	httpx.NoContent(w)
}

// addImage attaches an image (the request body, up to 1 MB) to a ticket.
func (m *Module) addImage(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "ticket not found")
		return
	}
	uid := userID(r)
	cur, err := m.store.Get(r.Context(), uid, id)
	if err != nil {
		httpx.StoreError(w, err, "ticket")
		return
	}
	if len(cur.ImageIDs) >= MaxImages {
		httpx.Error(w, 400, "a ticket can have at most 8 images")
		return
	}
	data, mime, ok := images.Read(w, r, uid)
	if !ok {
		return
	}
	img, err := m.images.Put(r.Context(), data, mime, &uid)
	if err != nil {
		httpx.StoreError(w, err, "image")
		return
	}
	t, err := m.store.AddImage(r.Context(), uid, id, img)
	if err != nil {
		m.images.Delete(r.Context(), img)
		if errors.Is(err, ErrTooManyImages) {
			httpx.Error(w, 400, "a ticket can have at most 8 images")
			return
		}
		httpx.StoreError(w, err, "ticket")
		return
	}
	httpx.JSON(w, 201, t)
}

// removeImage detaches an image from a ticket and deletes it.
func (m *Module) removeImage(w http.ResponseWriter, r *http.Request) {
	id, img := r.PathValue("id"), r.PathValue("image")
	if !httpx.ValidUUID(id) || !httpx.ValidUUID(img) {
		httpx.Error(w, 404, "ticket not found")
		return
	}
	t, err := m.store.RemoveImage(r.Context(), userID(r), id, img)
	if err != nil {
		httpx.StoreError(w, err, "ticket")
		return
	}
	m.images.Delete(r.Context(), img)
	httpx.JSON(w, 200, t)
}

// carryOver: {period, start} — moves the previous period's unfinished tickets here.
func (m *Module) carryOver(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Period string `json:"period"`
		Start  string `json:"start"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	period, start, ok := periodParams(w, in.Period, in.Start)
	if !ok {
		return
	}
	n, err := m.store.CarryOver(r.Context(), userID(r), period, start)
	if err != nil {
		httpx.StoreError(w, err, "tickets")
		return
	}
	httpx.JSON(w, 200, map[string]int{"moved": n})
}

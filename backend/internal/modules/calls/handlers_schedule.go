package calls

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"businesscenter/internal/platform/httpx"
)

// ScheduleEvent is one block on the combined schedule: a Google Calendar
// event or an interview.
type ScheduleEvent struct {
	ID           string    `json:"id"`
	Kind         string    `json:"kind"` // calendar | interview
	ConnectionID *string   `json:"connection_id"`
	Person       string    `json:"person"`
	Color        *int      `json:"color"`
	Title        string    `json:"title"`
	Start        time.Time `json:"start"`
	End          time.Time `json:"end"`
	AllDay       bool      `json:"all_day"`
	Location     string    `json:"location"`
	MeetingURL   string    `json:"meeting_url"`
	Link         string    `json:"link"` // open in Google Calendar
	Busy         bool      `json:"busy"`
	Provider     string    `json:"provider,omitempty"` // calendar events: google | microsoft
	// interview only
	InterviewID *string `json:"interview_id,omitempty"`
	Status      string  `json:"status,omitempty"`
	Candidate   string  `json:"candidate,omitempty"`
}

type syncError struct {
	ConnectionID string `json:"connection_id"`
	Person       string `json:"person"`
	Message      string `json:"message"`
}

// a year view plus a little slack for zone offsets
const maxRange = 370 * 24 * time.Hour

func parseRange(r *http.Request) (time.Time, time.Time, string) {
	from, err1 := time.Parse(time.RFC3339, r.URL.Query().Get("from"))
	to, err2 := time.Parse(time.RFC3339, r.URL.Query().Get("to"))
	switch {
	case err1 != nil || err2 != nil:
		return from, to, "from and to must be RFC 3339 timestamps"
	case !to.After(from):
		return from, to, "to must be after from"
	case to.Sub(from) > maxRange:
		return from, to, "range is limited to about a year"
	}
	return from, to, ""
}

func intPtr(v int) *int { return &v }

func interviewEvent(iv Interview) ScheduleEvent {
	id := iv.ID
	return ScheduleEvent{
		ID: "iv:" + iv.ID, Kind: "interview", ConnectionID: iv.ConnectionID, Person: iv.InterviewerName, Color: iv.Color,
		Title: iv.Title, Start: iv.StartsAt, End: iv.EndsAt, Location: iv.Location, Busy: iv.Status == "scheduled",
		InterviewID: &id, Status: iv.Status, Candidate: iv.CandidateName,
	}
}

func calendarEventFor(c Connection, e providerEvent) ScheduleEvent {
	id := c.ID
	title := e.Title
	if title == "" {
		title = "(busy)"
	}
	return ScheduleEvent{
		ID: "cal:" + c.ID + ":" + e.ID, Kind: "calendar", ConnectionID: &id, Person: c.PersonName, Color: intPtr(c.Color),
		Title: title, Start: e.Start, End: e.End, AllDay: e.AllDay, Location: e.Location, MeetingURL: e.MeetingURL, Link: e.Link,
		Busy: e.Busy, Provider: c.Provider,
	}
}

// fetchCalendars loads events for the given connections in parallel.
func (m *Module) fetchCalendars(ctx context.Context, conns []Connection, from, to time.Time) ([]ScheduleEvent, []syncError) {
	var (
		mu     sync.Mutex
		wg     sync.WaitGroup
		events []ScheduleEvent
		errs   []syncError
		sem    = make(chan struct{}, 6)
	)
	for _, c := range conns {
		wg.Add(1)
		go func(c Connection) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			cctx, cancel := context.WithTimeout(ctx, 12*time.Second)
			defer cancel()

			var list []providerEvent
			client, p, err := m.clientFor(cctx, c)
			if err == nil {
				list, err = p.Events(cctx, client, from, to)
				if err != nil && isAuthError(err) {
					m.tok().forget(c.ID)
					err = grantError(err)
				}
			}
			m.store.MarkSync(context.WithoutCancel(ctx), c.ID, err)
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				errs = append(errs, syncError{ConnectionID: c.ID, Person: c.PersonName, Message: err.Error()})
				return
			}
			for _, e := range list {
				events = append(events, calendarEventFor(c, e))
			}
		}(c)
	}
	wg.Wait()
	return events, errs
}

// selectConnections returns the connections named in ?connections=a,b (all if empty).
func (m *Module) selectConnections(r *http.Request) ([]Connection, error) {
	all, err := m.store.Connections(r.Context())
	if err != nil {
		return nil, err
	}
	all = slices.DeleteFunc(all, func(c Connection) bool { return !c.Calendar })
	want := r.URL.Query().Get("connections")
	if want == "" {
		return all, nil
	}
	ids := strings.Split(want, ",")
	return slices.DeleteFunc(all, func(c Connection) bool { return !slices.Contains(ids, c.ID) }), nil
}

// schedule merges everyone's calendar events with interviews in [from, to).
func (m *Module) schedule(w http.ResponseWriter, r *http.Request) {
	from, to, problem := parseRange(r)
	if problem != "" {
		httpx.Error(w, 400, problem)
		return
	}
	ctx := r.Context()
	conns, err := m.selectConnections(r)
	if err != nil {
		httpx.StoreError(w, err, "connections")
		return
	}
	events := []ScheduleEvent{}
	errs := []syncError{}
	if len(conns) > 0 {
		events, errs = m.fetchCalendars(ctx, conns, from, to)
		if events == nil {
			events = []ScheduleEvent{}
		}
		if errs == nil {
			errs = []syncError{}
		}
	}
	ivs, err := m.store.Interviews(ctx, InterviewFilter{From: &from, To: &to, ConnectionID: "", Limit: 2000})
	if err != nil {
		httpx.StoreError(w, err, "interviews")
		return
	}
	wanted := r.URL.Query().Get("connections")
	for _, iv := range ivs {
		// when filtering by person, keep only their interviews (unlinked ones always show)
		if wanted != "" && iv.ConnectionID != nil && !strings.Contains(wanted, *iv.ConnectionID) {
			continue
		}
		events = append(events, interviewEvent(iv))
	}
	slices.SortFunc(events, func(a, b ScheduleEvent) int { return a.Start.Compare(b.Start) })
	httpx.JSON(w, 200, map[string]any{"events": events, "errors": errs, "google_configured": m.anyProvider(), "providers": m.providerStatus()})
}

// conflicts lists busy calendar events and scheduled interviews that overlap
// [start, end) for one interviewer — used live by the interview form.
func (m *Module) conflicts(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	start, err1 := time.Parse(time.RFC3339, q.Get("start"))
	end, err2 := time.Parse(time.RFC3339, q.Get("end"))
	connID := q.Get("connection_id")
	exclude := q.Get("exclude")
	if err1 != nil || err2 != nil || !end.After(start) || end.Sub(start) > 24*time.Hour {
		httpx.Error(w, 400, "start and end must be RFC 3339 timestamps less than a day apart")
		return
	}
	if !httpx.ValidUUID(connID) {
		httpx.JSON(w, 200, map[string]any{"conflicts": []ScheduleEvent{}, "errors": []syncError{}})
		return
	}
	ctx := r.Context()
	c, err := m.store.Connection(ctx, connID)
	if err != nil {
		httpx.StoreError(w, err, "calendar")
		return
	}
	out := []ScheduleEvent{}
	errs := []syncError{}
	if c.Calendar {
		events, e := m.fetchCalendars(ctx, []Connection{c}, start, end)
		errs = append(errs, e...)
		for _, ev := range events {
			if ev.Busy && ev.Start.Before(end) && ev.End.After(start) {
				out = append(out, ev)
			}
		}
	}
	ivs, err := m.store.Interviews(ctx, InterviewFilter{From: &start, To: &end, Status: "scheduled", ConnectionID: connID, Limit: 50})
	if err != nil {
		httpx.StoreError(w, err, "interviews")
		return
	}
	for _, iv := range ivs {
		if iv.ID != exclude {
			out = append(out, interviewEvent(iv))
		}
	}
	httpx.JSON(w, 200, map[string]any{"conflicts": out, "errors": errs})
}

// stats feeds the home page; tz_offset (minutes, as JS getTimezoneOffset)
// makes "today" match the viewer's day.
func (m *Module) stats(w http.ResponseWriter, r *http.Request) {
	offset := 0
	if v := r.URL.Query().Get("tz_offset"); v != "" {
		if d, err := time.ParseDuration(v + "m"); err == nil && d > -15*time.Hour && d < 15*time.Hour {
			offset = int(d.Minutes())
		}
	}
	loc := time.FixedZone("viewer", -offset*60)
	now := time.Now().In(loc)
	dayStart := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, loc)
	dayEnd, weekEnd := dayStart.AddDate(0, 0, 1), dayStart.AddDate(0, 0, 7)
	st, err := m.store.Stats(r.Context(), dayStart, dayEnd, weekEnd)
	if err != nil {
		httpx.StoreError(w, err, "stats")
		return
	}

	// the dashboard counts meetings from people's calendars too, not only
	// interviews created here (sync problems show up as failing connections)
	agenda := []ScheduleEvent{}
	for _, iv := range st.Upcoming {
		agenda = append(agenda, interviewEvent(iv))
	}
	st.PeopleToday = []PersonCount{}
	if conns, err := m.store.Connections(r.Context()); err == nil {
		conns = slices.DeleteFunc(conns, func(c Connection) bool { return !c.Calendar })
		perPerson := map[string]int{}
		for _, c := range conns {
			st.PeopleToday = append(st.PeopleToday, PersonCount{ConnectionID: c.ID, Person: c.PersonName, Color: c.Color})
		}
		for _, iv := range st.Upcoming {
			if iv.ConnectionID != nil && !iv.StartsAt.Before(dayStart) && iv.StartsAt.Before(dayEnd) {
				perPerson[*iv.ConnectionID]++
			}
		}
		if len(conns) > 0 {
			events, _ := m.fetchCalendars(r.Context(), conns, dayStart, weekEnd)
			now := time.Now()
			for _, e := range events {
				// interviews live in people's calendars: every timed, busy event counts
				if e.AllDay || !e.Busy {
					continue
				}
				if !e.Start.Before(dayStart) && e.Start.Before(dayEnd) {
					st.MeetingsToday++
					if e.ConnectionID != nil {
						perPerson[*e.ConnectionID]++
					}
				}
				st.MeetingsWeek++
				if e.End.After(now) {
					agenda = append(agenda, e)
				}
			}
		}
		for i := range st.PeopleToday {
			st.PeopleToday[i].Count = perPerson[st.PeopleToday[i].ConnectionID]
		}
		slices.SortStableFunc(st.PeopleToday, func(a, b PersonCount) int { return b.Count - a.Count })
	}
	slices.SortFunc(agenda, func(a, b ScheduleEvent) int { return a.Start.Compare(b.Start) })
	st.Agenda = agenda[:min(len(agenda), 6)]
	httpx.JSON(w, 200, st)
}

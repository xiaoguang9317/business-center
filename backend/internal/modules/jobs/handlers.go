package jobs

import (
	"errors"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
)

// ---- mailboxes & profiles ----

type mailboxView struct {
	ID        string `json:"id"`
	Person    string `json:"person"`
	Email     string `json:"email"`
	Provider  string `json:"provider"`
	Status    string `json:"status"`
	ProfileID string `json:"profile_id"` // the profile it already belongs to ("" = free)
}

// listMailboxes offers the connected mailboxes for the profile form.
func (m *Module) listMailboxes(w http.ResponseWriter, r *http.Request) {
	boxes, err := m.mail.Mailboxes(r.Context())
	if err != nil {
		httpx.StoreError(w, err, "mailboxes")
		return
	}
	links, err := m.store.Links(r.Context(), "")
	if err != nil {
		httpx.StoreError(w, err, "mailboxes")
		return
	}
	owner := map[string]string{}
	for _, l := range links {
		owner[l.ConnectionID] = l.ProfileID
	}
	out := make([]mailboxView, len(boxes))
	for i, b := range boxes {
		out[i] = mailboxView{ID: b.ID, Person: b.Person, Email: b.Email, Provider: b.Provider, Status: b.Status, ProfileID: owner[b.ID]}
	}
	httpx.JSON(w, 200, out)
}

func (m *Module) listProfiles(w http.ResponseWriter, r *http.Request) {
	ps, err := m.profiles(r)
	if err != nil {
		httpx.StoreError(w, err, "profiles")
		return
	}
	httpx.JSON(w, 200, ps)
}

// profiles loads the profiles with their mailboxes' current details.
func (m *Module) profiles(r *http.Request) ([]Profile, error) {
	ps, err := m.store.Profiles(r.Context())
	if err != nil {
		return nil, err
	}
	boxes, _ := m.mail.Mailboxes(r.Context())
	byID := map[string]Mailbox{}
	for _, b := range boxes {
		byID[b.ID] = b
	}
	for i := range ps {
		for j, mb := range ps[i].Mailboxes {
			if b, ok := byID[mb.ID]; ok {
				ps[i].Mailboxes[j].Email, ps[i].Mailboxes[j].Provider, ps[i].Mailboxes[j].Status = b.Email, b.Provider, b.Status
			} else {
				ps[i].Mailboxes[j].Status = "disconnected"
			}
		}
	}
	if ps == nil {
		ps = []Profile{}
	}
	return ps, nil
}

type profileBody struct {
	FullName   string   `json:"full_name"`
	Location   string   `json:"location"`
	Role       string   `json:"role"`
	Notes      string   `json:"notes"`
	Color      *int     `json:"color"`
	MailboxIDs []string `json:"mailbox_ids"`
}

func (m *Module) readProfile(w http.ResponseWriter, r *http.Request, id string) (ProfileInput, bool) {
	var in profileBody
	if !httpx.Decode(w, r, &in) {
		return ProfileInput{}, false
	}
	p := ProfileInput{FullName: strings.TrimSpace(in.FullName), Location: strings.TrimSpace(in.Location), Role: strings.TrimSpace(in.Role), Notes: strings.TrimSpace(in.Notes)}
	switch {
	case p.FullName == "" || len(p.FullName) > 120:
		httpx.Error(w, 400, "full name is required (max 120 characters)")
		return p, false
	case len(p.Location) > 120 || len(p.Role) > 120:
		httpx.Error(w, 400, "location and role are limited to 120 characters")
		return p, false
	case len(p.Notes) > 2000:
		httpx.Error(w, 400, "notes are limited to 2000 characters")
		return p, false
	}
	if in.Color != nil {
		if *in.Color < 0 || *in.Color >= paletteSize {
			httpx.Error(w, 400, "unknown color")
			return p, false
		}
		p.Color = *in.Color
	} else if id == "" {
		p.Color = m.store.NextColor(r.Context())
	}
	// mailboxes must exist and not belong to another profile
	boxes, err := m.mail.Mailboxes(r.Context())
	if err != nil {
		httpx.StoreError(w, err, "mailboxes")
		return p, false
	}
	links, err := m.store.Links(r.Context(), "")
	if err != nil {
		httpx.StoreError(w, err, "mailboxes")
		return p, false
	}
	for _, mid := range in.MailboxIDs {
		if !slices.ContainsFunc(boxes, func(b Mailbox) bool { return b.ID == mid }) {
			httpx.Error(w, 400, "unknown mailbox")
			return p, false
		}
		if slices.ContainsFunc(links, func(l Link) bool { return l.ConnectionID == mid && l.ProfileID != id }) {
			httpx.Error(w, 409, "that mailbox already belongs to another profile")
			return p, false
		}
		if !slices.Contains(p.MailboxIDs, mid) {
			p.MailboxIDs = append(p.MailboxIDs, mid)
		}
	}
	if p.MailboxIDs == nil {
		p.MailboxIDs = []string{}
	}
	return p, true
}

func (m *Module) profileJSON(w http.ResponseWriter, r *http.Request, code int, id string) {
	ps, err := m.profiles(r)
	if err != nil {
		httpx.StoreError(w, err, "profile")
		return
	}
	for _, p := range ps {
		if p.ID == id {
			httpx.JSON(w, code, p)
			return
		}
	}
	httpx.Error(w, 404, "profile not found")
}

func (m *Module) createProfile(w http.ResponseWriter, r *http.Request) {
	in, ok := m.readProfile(w, r, "")
	if !ok {
		return
	}
	by := authz.FromContext(r.Context()).ID
	id, err := m.store.SaveProfile(r.Context(), "", in, &by)
	if err != nil {
		profileStoreError(w, err)
		return
	}
	m.profileJSON(w, r, 201, id)
}

func (m *Module) updateProfile(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) || !m.store.ProfileExists(r.Context(), id) {
		httpx.Error(w, 404, "profile not found")
		return
	}
	in, ok := m.readProfile(w, r, id)
	if !ok {
		return
	}
	if _, err := m.store.SaveProfile(r.Context(), id, in, nil); err != nil {
		profileStoreError(w, err)
		return
	}
	m.profileJSON(w, r, 200, id)
}

func profileStoreError(w http.ResponseWriter, err error) {
	if errors.Is(err, database.ErrConflict) {
		httpx.Error(w, 409, "that mailbox already belongs to another profile")
		return
	}
	httpx.StoreError(w, err, "profile")
}

func (m *Module) deleteProfile(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "profile not found")
		return
	}
	if err := m.store.DeleteProfile(r.Context(), id); err != nil {
		httpx.StoreError(w, err, "profile")
		return
	}
	httpx.NoContent(w)
}

// ---- sync ----

func (m *Module) sync(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ProfileID string `json:"profile_id"`
		StaleOnly bool   `json:"stale_only"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	if in.ProfileID != "" && !httpx.ValidUUID(in.ProfileID) {
		httpx.Error(w, 404, "profile not found")
		return
	}
	// a forced sync of every mailbox needs manage rights
	if !in.StaleOnly && !authz.FromContext(r.Context()).Can(PermManage) {
		in.StaleOnly = true
	}
	res, err := m.runSync(r.Context(), in.ProfileID, in.StaleOnly)
	if err != nil {
		httpx.StoreError(w, err, "sync")
		return
	}
	httpx.JSON(w, 200, res)
}

// ---- applications ----

func (m *Module) listApplications(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	f := AppFilter{ProfileID: q.Get("profile"), Stage: q.Get("stage"), Query: strings.TrimSpace(q.Get("q")), Limit: 50}
	if f.ProfileID != "" && !httpx.ValidUUID(f.ProfileID) {
		httpx.Error(w, 400, "unknown profile")
		return
	}
	if f.Stage != "" && !validStage(f.Stage) {
		httpx.Error(w, 400, "unknown stage")
		return
	}
	if v, err := strconv.Atoi(q.Get("limit")); err == nil && v > 0 && v <= 200 {
		f.Limit = v
	}
	if v, err := strconv.Atoi(q.Get("offset")); err == nil && v >= 0 {
		f.Offset = v
	}
	for key, dst := range map[string]**time.Time{"from": &f.From, "to": &f.To} {
		if s := q.Get(key); s != "" {
			t, err := time.Parse(time.RFC3339, s)
			if err != nil {
				httpx.Error(w, 400, key+" must be an RFC 3339 timestamp")
				return
			}
			*dst = &t
		}
	}
	list, total, err := m.store.Applications(r.Context(), f)
	if err != nil {
		httpx.StoreError(w, err, "applications")
		return
	}
	if list == nil {
		list = []Application{}
	}
	httpx.JSON(w, 200, map[string]any{"items": list, "total": total})
}

type appBody struct {
	ProfileID  string     `json:"profile_id"`
	Stage      string     `json:"stage"`
	Company    string     `json:"company"`
	Title      string     `json:"title"`
	Source     string     `json:"source"`
	OccurredAt *time.Time `json:"occurred_at"`
}

func (m *Module) readApp(w http.ResponseWriter, r *http.Request) (AppInput, bool) {
	var in appBody
	if !httpx.Decode(w, r, &in) {
		return AppInput{}, false
	}
	a := AppInput{ProfileID: in.ProfileID, Stage: in.Stage, Company: strings.TrimSpace(in.Company), Title: strings.TrimSpace(in.Title), Source: strings.TrimSpace(in.Source)}
	if a.Stage == "" {
		a.Stage = string(stageApplied)
	}
	if a.Source == "" {
		a.Source = "Manual"
	}
	a.OccurredAt = time.Now()
	if in.OccurredAt != nil {
		a.OccurredAt = *in.OccurredAt
	}
	switch {
	case !httpx.ValidUUID(a.ProfileID) || !m.store.ProfileExists(r.Context(), a.ProfileID):
		httpx.Error(w, 400, "choose a profile")
		return a, false
	case !validStage(a.Stage):
		httpx.Error(w, 400, "unknown stage")
		return a, false
	case a.Company == "" && a.Title == "":
		httpx.Error(w, 400, "enter the company or the job title")
		return a, false
	case len(a.Company) > 200 || len(a.Title) > 300 || len(a.Source) > 60:
		httpx.Error(w, 400, "company, title or source is too long")
		return a, false
	}
	return a, true
}

func (m *Module) createApplication(w http.ResponseWriter, r *http.Request) {
	in, ok := m.readApp(w, r)
	if !ok {
		return
	}
	by := authz.FromContext(r.Context()).ID
	a, err := m.store.CreateApplication(r.Context(), in, &by)
	if err != nil {
		httpx.StoreError(w, err, "application")
		return
	}
	httpx.JSON(w, 201, a)
}

func (m *Module) updateApplication(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "application not found")
		return
	}
	in, ok := m.readApp(w, r)
	if !ok {
		return
	}
	a, err := m.store.UpdateApplication(r.Context(), id, in)
	if err != nil {
		httpx.StoreError(w, err, "application")
		return
	}
	httpx.JSON(w, 200, a)
}

func (m *Module) deleteApplication(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "application not found")
		return
	}
	if err := m.store.DeleteApplication(r.Context(), id); err != nil {
		httpx.StoreError(w, err, "application")
		return
	}
	httpx.NoContent(w)
}

// ---- dashboard ----

type profileSeries struct {
	ProfileID string `json:"profile_id"`
	FullName  string `json:"full_name"`
	Color     int    `json:"color"`
	Applied   []int  `json:"applied"` // per day, aligned with dates
	Totals    struct {
		Applied   int `json:"applied"`
		Interview int `json:"interview"`
		Rejected  int `json:"rejected"`
		Offer     int `json:"offer"`
	} `json:"totals"`
}

// stats feeds the dashboard: applications per profile per day over ?days
// (7–365), stage totals, today and this week. tz_offset is JavaScript's
// getTimezoneOffset (minutes west of UTC), so days match the viewer.
func (m *Module) stats(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	days := 30
	if v, err := strconv.Atoi(q.Get("days")); err == nil && v >= 7 && v <= 365 {
		days = v
	}
	offsetMin := 0
	if v, err := strconv.Atoi(q.Get("tz_offset")); err == nil && v > -900 && v < 900 {
		offsetMin = -v
	}
	loc := time.FixedZone("viewer", offsetMin*60)
	now := time.Now().In(loc)
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, loc)
	start := today.AddDate(0, 0, -(days - 1))

	ps, err := m.store.Profiles(r.Context())
	if err != nil {
		httpx.StoreError(w, err, "profiles")
		return
	}
	counts, err := m.store.DailyCounts(r.Context(), start, offsetMin)
	if err != nil {
		httpx.StoreError(w, err, "stats")
		return
	}
	dates := make([]string, days)
	for i := range dates {
		dates[i] = start.AddDate(0, 0, i).Format("2006-01-02")
	}
	series := make([]profileSeries, len(ps))
	idx := map[string]int{}
	for i, p := range ps {
		series[i] = profileSeries{ProfileID: p.ID, FullName: p.FullName, Color: p.Color, Applied: make([]int, days)}
		idx[p.ID] = i
	}
	var totals struct {
		Applied   int `json:"applied"`
		Interview int `json:"interview"`
		Rejected  int `json:"rejected"`
		Offer     int `json:"offer"`
		Today     int `json:"today"`
		Week      int `json:"week"`
	}
	todayKey := today.Format("2006-01-02")
	weekStart := today.AddDate(0, 0, -6)
	for _, c := range counts {
		i, ok := idx[c.ProfileID]
		if !ok {
			continue
		}
		s := &series[i]
		switch stage(c.Stage) {
		case stageApplied:
			d := int(c.Day.Sub(time.Date(start.Year(), start.Month(), start.Day(), 0, 0, 0, 0, time.UTC)).Hours() / 24)
			if d >= 0 && d < days {
				s.Applied[d] += c.Count
			}
			s.Totals.Applied += c.Count
			totals.Applied += c.Count
			if c.Day.Format("2006-01-02") == todayKey {
				totals.Today += c.Count
			}
			if !c.Day.Before(time.Date(weekStart.Year(), weekStart.Month(), weekStart.Day(), 0, 0, 0, 0, time.UTC)) {
				totals.Week += c.Count
			}
		case stageInterview:
			s.Totals.Interview += c.Count
			totals.Interview += c.Count
		case stageRejected:
			s.Totals.Rejected += c.Count
			totals.Rejected += c.Count
		case stageOffer:
			s.Totals.Offer += c.Count
			totals.Offer += c.Count
		}
	}

	// sync state: the oldest successful sync, and mailboxes with problems
	var lastSync *time.Time
	links, _ := m.store.Links(r.Context(), "")
	failing := 0
	for _, l := range links {
		if l.LastError != "" {
			failing++
		}
		if l.LastSyncedAt != nil && (lastSync == nil || l.LastSyncedAt.Before(*lastSync)) {
			t := *l.LastSyncedAt
			lastSync = &t
		}
	}
	httpx.JSON(w, 200, map[string]any{
		"days": days, "dates": dates, "series": series, "totals": totals,
		"mailboxes": len(links), "failing_mailboxes": failing, "last_synced_at": lastSync,
	})
}

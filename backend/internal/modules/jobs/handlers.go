package jobs

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"log/slog"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/images"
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
	p := ProfileInput{FullName: strings.TrimSpace(in.FullName), Location: strings.ToUpper(strings.TrimSpace(in.Location)), Role: strings.TrimSpace(in.Role), Notes: strings.TrimSpace(in.Notes)}
	switch {
	case p.FullName == "" || len(p.FullName) > 120:
		httpx.Error(w, 400, "full name is required (max 120 characters)")
		return p, false
	case !validRegion(p.Location):
		httpx.Error(w, 400, "choose the location: US, EU, Asia or LATAM")
		return p, false
	case len(p.Role) > 120:
		httpx.Error(w, 400, "role is limited to 120 characters")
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
	photo := m.store.ProfilePhoto(r.Context(), id)
	if err := m.store.DeleteProfile(r.Context(), id); err != nil {
		httpx.StoreError(w, err, "profile")
		return
	}
	if photo != nil {
		m.images.Delete(r.Context(), *photo)
	}
	httpx.NoContent(w)
}

// setProfilePhoto uploads a profile's photo (the request body, up to 1 MB).
func (m *Module) setProfilePhoto(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) || !m.store.ProfileExists(r.Context(), id) {
		httpx.Error(w, 404, "profile not found")
		return
	}
	by := authz.FromContext(r.Context()).ID
	data, mime, ok := images.Read(w, r, by)
	if !ok {
		return
	}
	img, err := m.images.Put(r.Context(), data, mime, &by)
	if err != nil {
		httpx.StoreError(w, err, "image")
		return
	}
	m.saveProfilePhoto(w, r, id, &img)
}

// clearProfilePhoto removes a profile's photo.
func (m *Module) clearProfilePhoto(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "profile not found")
		return
	}
	m.saveProfilePhoto(w, r, id, nil)
}

func (m *Module) saveProfilePhoto(w http.ResponseWriter, r *http.Request, id string, img *string) {
	old, err := m.store.SetProfilePhoto(r.Context(), id, img)
	if err != nil {
		if img != nil {
			m.images.Delete(r.Context(), *img)
		}
		httpx.StoreError(w, err, "profile")
		return
	}
	if old != nil {
		m.images.Delete(r.Context(), *old)
	}
	m.profileJSON(w, r, 200, id)
}

// ---- browser-extension keys ----

const extKeyPrefix = "txk_"

func hashKey(k string) []byte {
	h := sha256.Sum256([]byte(k))
	return h[:]
}

// createExtKey makes (or replaces) a profile's extension key; it is shown once.
func (m *Module) createExtKey(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "profile not found")
		return
	}
	b := make([]byte, 24)
	rand.Read(b)
	key := extKeyPrefix + base64.RawURLEncoding.EncodeToString(b)
	if err := m.store.SetExtToken(r.Context(), id, hashKey(key)); err != nil {
		httpx.StoreError(w, err, "profile")
		return
	}
	slog.Info("extension key created", "profile", id, "by", authz.FromContext(r.Context()).Username)
	httpx.JSON(w, 201, map[string]string{"key": key, "server": m.appURL})
}

func (m *Module) deleteExtKey(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "profile not found")
		return
	}
	if err := m.store.ClearExtToken(r.Context(), id); err != nil {
		httpx.StoreError(w, err, "profile")
		return
	}
	httpx.NoContent(w)
}

// extProfile authenticates the extension by its key (Authorization: Bearer txk_…).
func (m *Module) extProfile(w http.ResponseWriter, r *http.Request) (id, name, role string, ok bool) {
	if !m.limit.Allow("ext:" + httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many requests")
		return "", "", "", false
	}
	key, found := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	if !found || !strings.HasPrefix(key, extKeyPrefix) || len(key) > 100 {
		httpx.Error(w, 401, "invalid extension key — create one on the profile in Business Center")
		return "", "", "", false
	}
	id, name, role, err := m.store.ProfileByExtToken(r.Context(), hashKey(key))
	if err != nil {
		httpx.Error(w, 401, "invalid extension key — create one on the profile in Business Center")
		return "", "", "", false
	}
	return id, name, role, true
}

// captureMe lets the extension show which profile its key belongs to.
func (m *Module) captureMe(w http.ResponseWriter, r *http.Request) {
	id, name, role, ok := m.extProfile(w, r)
	if !ok {
		return
	}
	httpx.JSON(w, 200, map[string]string{"profile_id": id, "full_name": name, "role": role, "app_url": m.appURL})
}

var externalIDPattern = regexp.MustCompile(`^[A-Za-z0-9._:-]{1,120}$`)

// capture stores an application reported by the extension: the job page
// URL (and its title), with applied = true.
func (m *Module) capture(w http.ResponseWriter, r *http.Request) {
	pid, _, _, ok := m.extProfile(w, r)
	if !ok {
		return
	}
	var in struct {
		URL          string `json:"url"`
		Applied      *bool  `json:"applied"`
		Title        string `json:"title"`
		GenerationID string `json:"generation_id"`
		AppliedAt    string `json:"applied_at"` // RFC 3339 with the browser's offset
		Timezone     string `json:"timezone"`   // the browser's IANA zone
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	if in.Applied != nil && !*in.Applied {
		httpx.JSON(w, 202, map[string]string{"status": "ignored"})
		return
	}
	in.URL = strings.TrimSpace(in.URL)
	u, err := url.Parse(in.URL)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || len(in.URL) > 2000 {
		httpx.Error(w, 400, "url must be the job page's http(s) address")
		return
	}
	if in.GenerationID != "" && !externalIDPattern.MatchString(in.GenerationID) {
		httpx.Error(w, 400, "invalid generation id")
		return
	}
	src := detectSource(in.URL, in.Title)
	title := src.Title
	if title == "" {
		title = trimLen(in.Title, 300)
	}
	// when it happened, as the extension saw it (a retried send keeps its
	// real time); a clock that is far off falls back to now
	at := time.Now()
	if t, err := time.Parse(time.RFC3339, in.AppliedAt); err == nil && t.Before(at.Add(5*time.Minute)) && t.After(at.Add(-30*24*time.Hour)) {
		at = t
	}
	a, dup, err := m.store.AddCapture(r.Context(), Capture{ProfileID: pid, ExternalID: in.GenerationID, URL: in.URL, Title: title,
		AppliedAt: at, TZ: cleanZone(in.Timezone, at), Src: src})
	if err != nil {
		httpx.StoreError(w, err, "application")
		return
	}
	code := 201
	if dup {
		code = 200
	} else {
		slog.Info("application captured", "profile", pid, "source", src.Name, "domain", src.Domain)
	}
	httpx.JSON(w, code, map[string]any{"application": a, "duplicate": dup})
}

// ---- applications ----

func (m *Module) listApplications(w http.ResponseWriter, r *http.Request) {
	m.sweep(r.Context())
	q := r.URL.Query()
	f := AppFilter{ProfileID: q.Get("profile"), Stage: q.Get("stage"), Query: strings.TrimSpace(q.Get("q")), Source: q.Get("source"), Limit: 50}
	if f.ProfileID != "" && !httpx.ValidUUID(f.ProfileID) {
		httpx.Error(w, 400, "unknown profile")
		return
	}
	if f.Stage != "" && !validStage(f.Stage) {
		httpx.Error(w, 400, "unknown stage")
		return
	}
	if f.RejectedStep = q.Get("rstep"); f.RejectedStep != "" && f.RejectedStep != "no_response" && !validStep(f.RejectedStep) {
		httpx.Error(w, 400, "unknown rejection step")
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
	OccurredAt *time.Time `json:"occurred_at"` // RFC 3339
	Timezone   string     `json:"timezone"`    // zone the time belongs to, e.g. "Asia/Shanghai"
	// optional; on PATCH a field that's left out keeps its value, null clears it
	RejectedStep optString `json:"rejected_step"` // application | intro | tech | final (with stage "rejected")
	ATSScore     optInt    `json:"ats_score"`     // 0–100
	Industry     *string   `json:"industry"`      // an industry key, "" = none
}

// optString / optInt tell "left out" (Set false) apart from null (Set, nil).
type optString struct {
	Set bool
	V   *string
}

func (o *optString) UnmarshalJSON(b []byte) error {
	o.Set = true
	if string(b) == "null" {
		o.V = nil
		return nil
	}
	return json.Unmarshal(b, &o.V)
}

type optInt struct {
	Set bool
	V   *int
}

func (o *optInt) UnmarshalJSON(b []byte) error {
	o.Set = true
	if string(b) == "null" {
		o.V = nil
		return nil
	}
	return json.Unmarshal(b, &o.V)
}

func (m *Module) readApp(w http.ResponseWriter, r *http.Request, existing *Application) (AppInput, bool) {
	var in appBody
	if !httpx.Decode(w, r, &in) {
		return AppInput{}, false
	}
	a := AppInput{ProfileID: in.ProfileID, Stage: in.Stage, Company: strings.TrimSpace(in.Company), Title: strings.TrimSpace(in.Title), Source: strings.TrimSpace(in.Source)}
	if existing != nil { // PATCH: missing fields keep their values (e.g. just the stage)
		if a.ProfileID == "" {
			a.ProfileID = existing.ProfileID
		}
		if a.Stage == "" {
			a.Stage = existing.Stage
		}
		if in.Company == "" {
			a.Company = existing.Company
		}
		if in.Title == "" {
			a.Title = existing.Title
		}
		if a.Source == "" {
			a.Source = existing.Source
		}
		a.OccurredAt, a.TZ = existing.OccurredAt, existing.AppliedTZ
		a.RejectedStep, a.ATSScore, a.Industry = existing.RejectedStep, existing.ATSScore, existing.Industry
	} else {
		if a.Stage == "" {
			a.Stage = string(stageApplied)
		}
		if a.Source == "" {
			a.Source = "Manual"
		}
		a.OccurredAt = time.Now()
	}
	if in.OccurredAt != nil {
		a.OccurredAt = *in.OccurredAt
	}
	if in.Timezone != "" || a.TZ == "" {
		a.TZ = cleanZone(in.Timezone, a.OccurredAt)
	}
	if in.ATSScore.Set {
		a.ATSScore = in.ATSScore.V
	}
	if in.Industry != nil {
		a.Industry = strings.TrimSpace(*in.Industry)
	}
	// where a rejection happened: as given, or — when it's just been rejected —
	// the step matching the stage it was at; cleared once it's no longer rejected
	if a.Stage == string(stageRejected) {
		switch {
		case in.RejectedStep.Set:
			a.RejectedStep = in.RejectedStep.V
		case existing == nil:
			step := stepApplication
			a.RejectedStep = &step
		case existing.Stage != string(stageRejected):
			step := stepAt(stage(existing.Stage))
			a.RejectedStep = &step
		}
	} else {
		a.RejectedStep = nil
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
	case a.RejectedStep != nil && !validStep(*a.RejectedStep):
		httpx.Error(w, 400, "unknown rejection step")
		return a, false
	case a.ATSScore != nil && (*a.ATSScore < 0 || *a.ATSScore > 100):
		httpx.Error(w, 400, "the ATS score must be between 0 and 100")
		return a, false
	case !validIndustry(a.Industry):
		httpx.Error(w, 400, "unknown industry")
		return a, false
	}
	return a, true
}

func (m *Module) createApplication(w http.ResponseWriter, r *http.Request) {
	in, ok := m.readApp(w, r, nil)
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
	existing, err := m.store.Application(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "application")
		return
	}
	in, ok := m.readApp(w, r, &existing)
	if !ok {
		return
	}
	by := authz.FromContext(r.Context()).ID
	a, err := m.store.UpdateApplication(r.Context(), id, existing, in, &by)
	if err != nil {
		httpx.StoreError(w, err, "application")
		return
	}
	httpx.JSON(w, 200, a)
}

// applicationHistory lists an application's stage changes, oldest first.
func (m *Module) applicationHistory(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "application not found")
		return
	}
	if _, err := m.store.Application(r.Context(), id); err != nil {
		httpx.StoreError(w, err, "application")
		return
	}
	events, err := m.store.History(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "history")
		return
	}
	if events == nil {
		events = []Event{}
	}
	httpx.JSON(w, 200, events)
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
	ProfileID string         `json:"profile_id"`
	FullName  string         `json:"full_name"`
	Color     int            `json:"color"`
	Applied   []int          `json:"applied"` // applications per day, aligned with dates
	Total     int            `json:"total"`
	Stages    map[string]int `json:"stages"` // current stage of the period's applications
}

func emptyStages() map[string]int {
	out := map[string]int{}
	for _, st := range stages {
		out[string(st)] = 0
	}
	return out
}

// stats feeds the dashboard for the last ?days (1 = today … 365): applications per
// profile per day (by the day they were applied), where those applications
// stand now, today / this week, and where they came from. tz_offset is
// JavaScript's getTimezoneOffset, so days match the viewer.
func (m *Module) stats(w http.ResponseWriter, r *http.Request) {
	m.sweep(r.Context())
	q := r.URL.Query()
	days := 30
	if v, err := strconv.Atoi(q.Get("days")); err == nil && v >= 1 && v <= 365 {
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
	// "this week" always needs 7 days, even when the range is shorter (today)
	span := max(days, 7)
	from := today.AddDate(0, 0, -(span - 1))
	fromUTC := time.Date(from.Year(), from.Month(), from.Day(), 0, 0, 0, 0, time.UTC) // day keys from the DB are UTC dates

	ps, ids, ok := m.filteredProfiles(w, r)
	if !ok {
		return
	}
	counts, err := m.store.DailyCounts(r.Context(), from, offsetMin, ids)
	if err != nil {
		httpx.StoreError(w, err, "stats")
		return
	}
	sources, err := m.store.SourceCounts(r.Context(), start, ids)
	if err != nil {
		httpx.StoreError(w, err, "stats")
		return
	}
	if sources == nil {
		sources = []SourceCount{}
	}
	rejectedSteps, err := m.store.RejectedSteps(r.Context(), start, ids)
	if err != nil {
		httpx.StoreError(w, err, "stats")
		return
	}
	if rejectedSteps == nil {
		rejectedSteps = []RejectedStepCount{}
	}
	matches, err := m.store.MatchGroups(r.Context(), start, ids)
	if err != nil {
		httpx.StoreError(w, err, "stats")
		return
	}
	if matches == nil {
		matches = []MatchGroup{}
	}

	dates := make([]string, days)
	for i := range dates {
		dates[i] = start.AddDate(0, 0, i).Format("2006-01-02")
	}
	series := make([]profileSeries, len(ps))
	idx := map[string]int{}
	for i, p := range ps {
		series[i] = profileSeries{ProfileID: p.ID, FullName: p.FullName, Color: p.Color, Applied: make([]int, days), Stages: emptyStages()}
		idx[p.ID] = i
	}
	totals := struct {
		Total  int            `json:"total"`
		Today  int            `json:"today"`
		Week   int            `json:"week"`
		Stages map[string]int `json:"stages"`
	}{Stages: emptyStages()}
	for _, c := range counts {
		i, ok := idx[c.ProfileID]
		if !ok {
			continue
		}
		d := int(c.Day.Sub(fromUTC).Hours() / 24) // 0 … span-1, today = span-1
		if d < 0 || d >= span {
			continue
		}
		if d == span-1 {
			totals.Today += c.Count
		}
		if d >= span-7 {
			totals.Week += c.Count
		}
		d -= span - days // position inside the chosen range
		if d < 0 {
			continue
		}
		s := &series[i]
		s.Applied[d] += c.Count
		s.Total += c.Count
		s.Stages[c.Stage] += c.Count
		totals.Total += c.Count
		totals.Stages[c.Stage] += c.Count
	}
	httpx.JSON(w, 200, map[string]any{"days": days, "dates": dates, "series": series, "totals": totals, "sources": sources, "rejected_steps": rejectedSteps, "matches": matches})
}

// filteredProfiles applies the dashboard's ?region= and ?profile= filters.
// ids is nil when nothing is filtered (every profile, including new ones).
func (m *Module) filteredProfiles(w http.ResponseWriter, r *http.Request) ([]Profile, []string, bool) {
	q := r.URL.Query()
	region := strings.ToUpper(q.Get("region"))
	pid := q.Get("profile")
	if region != "" && !validRegion(region) {
		httpx.Error(w, 400, "unknown region")
		return nil, nil, false
	}
	if pid != "" && !httpx.ValidUUID(pid) {
		httpx.Error(w, 400, "unknown profile")
		return nil, nil, false
	}
	ps, err := m.store.Profiles(r.Context())
	if err != nil {
		httpx.StoreError(w, err, "profiles")
		return nil, nil, false
	}
	if region == "" && pid == "" {
		return ps, nil, true
	}
	out, ids := []Profile{}, []string{}
	for _, p := range ps {
		if (region == "" || p.Location == region) && (pid == "" || p.ID == pid) {
			out = append(out, p)
			ids = append(ids, p.ID)
		}
	}
	return out, ids, true
}

// regionZones is the time zone the hourly chart uses for a region.
var regionZones = map[string]string{
	"US":    "America/New_York",  // Eastern (EST/EDT)
	"EU":    "Europe/Athens",     // EET/EEST
	"LATAM": "America/Sao_Paulo", // Brasília time
	"ASIA":  "Asia/Shanghai",     // Beijing time
}

type hourlyLine struct {
	Sum   []int     `json:"sum"` // per hour 0–23
	Avg   []float64 `json:"avg"` // sum ÷ days
	Total int       `json:"total"`
}

func newLine() *hourlyLine { return &hourlyLine{Sum: make([]int, 24), Avg: make([]float64, 24)} }

// hourly counts applications per hour of the day (0–23) over a date range,
// as three lines: applied (every application), interviewed (reached an
// interview, technical or final round, or an offer) and rejected — each
// placed at the hour it was applied. Sum and average per day.
//
//	?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive; default the last 30 days)
//	&region=US|EU|ASIA|LATAM — also picks the time zone (US Eastern, EET,
//	Brasília, Beijing); without a region, &tz=<IANA> (the viewer's zone).
func (m *Module) hourly(w http.ResponseWriter, r *http.Request) {
	m.sweep(r.Context())
	q := r.URL.Query()
	region := strings.ToUpper(q.Get("region"))
	if region != "" && !validRegion(region) {
		httpx.Error(w, 400, "unknown region")
		return
	}
	zoneName := q.Get("tz")
	if region != "" {
		zoneName = regionZones[region]
	}
	loc := time.UTC
	if zoneName != "" {
		l, err := time.LoadLocation(zoneName)
		if err != nil {
			httpx.Error(w, 400, "unknown time zone")
			return
		}
		loc = l
	}
	now := time.Now().In(loc)
	from, to, days, ok := dateRange(w, q, now)
	if !ok {
		return
	}
	var ids []string
	if region != "" {
		ps, err := m.store.Profiles(r.Context())
		if err != nil {
			httpx.StoreError(w, err, "profiles")
			return
		}
		ids = []string{}
		for _, p := range ps {
			if p.Location == region {
				ids = append(ids, p.ID)
			}
		}
	}
	// every zone is within ±14 h of UTC: fetch a little wider, then keep the
	// applications whose local date falls in the range
	rows, err := m.store.AppliedTimes(r.Context(), from.Add(-15*time.Hour), to.AddDate(0, 0, 1).Add(15*time.Hour), ids)
	if err != nil {
		httpx.StoreError(w, err, "stats")
		return
	}
	lines := map[string]*hourlyLine{"applied": newLine(), "interviewed": newLine(), "rejected": newLine()}
	for _, a := range rows {
		lt := a.At.In(loc)
		day := time.Date(lt.Year(), lt.Month(), lt.Day(), 0, 0, 0, 0, time.UTC)
		if day.Before(from) || day.After(to) {
			continue
		}
		h := lt.Hour()
		add := func(l *hourlyLine) { l.Sum[h]++; l.Total++ }
		add(lines["applied"])
		switch stage(a.Stage) {
		case stageInterview, stageTech, stageFinal, stageOffer:
			add(lines["interviewed"])
		case stageRejected:
			add(lines["rejected"])
		}
	}
	round := func(v float64) float64 { return float64(int(v*100+0.5)) / 100 }
	for _, l := range lines {
		for h := 0; h < 24; h++ {
			l.Avg[h] = round(float64(l.Sum[h]) / float64(days))
		}
	}
	httpx.JSON(w, 200, map[string]any{
		"from": from.Format("2006-01-02"), "to": to.Format("2006-01-02"), "days": days,
		"region": region, "tz": loc.String(), "tz_abbr": now.Format("MST"), "utc_offset": now.Format("-07:00"),
		"lines": lines, "avg_per_day": round(float64(lines["applied"].Total) / float64(days)),
	})
}

// dateRange reads ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive, as UTC-midnight
// dates; default the 30 days up to now's date), at most a year.
func dateRange(w http.ResponseWriter, q url.Values, now time.Time) (from, to time.Time, days int, ok bool) {
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	from, to = today.AddDate(0, 0, -29), today
	for key, dst := range map[string]*time.Time{"from": &from, "to": &to} {
		if s := q.Get(key); s != "" {
			d, err := time.Parse("2006-01-02", s)
			if err != nil {
				httpx.Error(w, 400, key+" must be a date (YYYY-MM-DD)")
				return from, to, 0, false
			}
			*dst = d
		}
	}
	if to.Before(from) {
		httpx.Error(w, 400, "the end date is before the start date")
		return from, to, 0, false
	}
	days = int(to.Sub(from).Hours()/24) + 1
	if days > 366 {
		httpx.Error(w, 400, "the date range is limited to a year")
		return from, to, 0, false
	}
	return from, to, days, true
}

// responseGroup is the time from applying to the first answer for some applications.
type responseGroup struct {
	Count       int      `json:"count"`
	AvgHours    *float64 `json:"avg_hours"`    // nil when there's none
	MedianHours *float64 `json:"median_hours"` // nil when there's none
}

func newResponseGroup(hours []float64) responseGroup {
	g := responseGroup{Count: len(hours)}
	if len(hours) == 0 {
		return g
	}
	sort.Float64s(hours)
	sum := 0.0
	for _, h := range hours {
		sum += h
	}
	avg := round1(sum / float64(len(hours)))
	mid := len(hours) / 2
	med := hours[mid]
	if len(hours)%2 == 0 {
		med = (hours[mid-1] + hours[mid]) / 2
	}
	med = round1(med)
	g.AvgHours, g.MedianHours = &avg, &med
	return g
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }

type regionResponse struct {
	Region       string        `json:"region"`
	TZ           string        `json:"tz"`
	TZAbbr       string        `json:"tz_abbr"`
	UTCOffset    string        `json:"utc_offset"`
	Applications int           `json:"applications"`
	Answered     responseGroup `json:"answered"`    // the first answer, interview or rejection
	Interview    responseGroup `json:"interview"`   // first answers that were an interview
	Rejection    responseGroup `json:"rejection"`   // first answers that were a rejection
	NoResponse   int           `json:"no_response"` // rejected automatically after two weeks without an answer
	Waiting      int           `json:"waiting"`     // no answer yet
	Undated      int           `json:"undated"`     // answered before stage history was kept: no answer date
}

// responseTimes is how long applications wait for their first answer, per
// region: from applying to the first stage change made by hand to an
// interview stage or to rejected. Each region reads ?from=&to= (inclusive
// dates, default the last 30 days) in its own time zone — the same zones as
// the hourly chart (US Eastern, EET, Brasília, Beijing).
func (m *Module) responseTimes(w http.ResponseWriter, r *http.Request) {
	m.sweep(r.Context())
	from, to, days, ok := dateRange(w, r.URL.Query(), time.Now().UTC())
	if !ok {
		return
	}
	// every zone is within ±14 h of UTC: fetch a little wider, then keep the
	// applications whose local date (in their region's zone) falls in the range
	rows, err := m.store.ResponseRows(r.Context(), from.Add(-15*time.Hour), to.AddDate(0, 0, 1).Add(15*time.Hour))
	if err != nil {
		httpx.StoreError(w, err, "stats")
		return
	}
	type acc struct {
		loc                         *time.Location
		apps, noResponse, waiting   int
		undated                     int
		answered, interview, reject []float64
	}
	byRegion := map[string]*acc{}
	for _, reg := range regions {
		loc, err := time.LoadLocation(regionZones[reg])
		if err != nil {
			loc = time.UTC
		}
		byRegion[reg] = &acc{loc: loc}
	}
	for _, x := range rows {
		a := byRegion[x.Region]
		if a == nil {
			continue
		}
		lt := x.At.In(a.loc)
		day := time.Date(lt.Year(), lt.Month(), lt.Day(), 0, 0, 0, 0, time.UTC)
		if day.Before(from) || day.After(to) {
			continue
		}
		a.apps++
		if x.AnsweredAt == nil {
			switch {
			case x.AutoRejected:
				a.noResponse++
			case stage(x.Stage) == stageApplied:
				a.waiting++
			default:
				a.undated++
			}
			continue
		}
		h := max(x.AnsweredAt.Sub(x.At).Hours(), 0)
		a.answered = append(a.answered, h)
		if stage(x.AnsweredTo) == stageRejected {
			a.reject = append(a.reject, h)
		} else {
			a.interview = append(a.interview, h)
		}
	}
	now := time.Now()
	out := make([]regionResponse, 0, len(regions))
	for _, reg := range regions {
		a := byRegion[reg]
		ln := now.In(a.loc)
		out = append(out, regionResponse{
			Region: reg, TZ: a.loc.String(), TZAbbr: ln.Format("MST"), UTCOffset: ln.Format("-07:00"),
			Applications: a.apps, NoResponse: a.noResponse, Waiting: a.waiting, Undated: a.undated,
			Answered: newResponseGroup(a.answered), Interview: newResponseGroup(a.interview), Rejection: newResponseGroup(a.reject),
		})
	}
	httpx.JSON(w, 200, map[string]any{"from": from.Format("2006-01-02"), "to": to.Format("2006-01-02"), "days": days, "regions": out})
}

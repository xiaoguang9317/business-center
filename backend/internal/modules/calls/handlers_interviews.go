package calls

import (
	"errors"
	"net/http"
	"net/mail"
	"strconv"
	"strings"
	"time"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
)

var statuses = map[string]bool{"scheduled": true, "completed": true, "cancelled": true, "no_show": true}

func (m *Module) listInterviews(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	f := InterviewFilter{Status: q.Get("status"), Query: q.Get("q"), ConnectionID: q.Get("connection"), Limit: 500}
	if f.Status != "" && !statuses[f.Status] {
		httpx.Error(w, 400, "unknown status")
		return
	}
	if f.ConnectionID != "" && !httpx.ValidUUID(f.ConnectionID) {
		httpx.Error(w, 400, "connection must be a UUID")
		return
	}
	for key, dst := range map[string]**time.Time{"from": &f.From, "to": &f.To} {
		if v := q.Get(key); v != "" {
			t, err := time.Parse(time.RFC3339, v)
			if err != nil {
				httpx.Error(w, 400, key+" must be an RFC 3339 timestamp")
				return
			}
			*dst = &t
		}
	}
	if v, err := strconv.Atoi(q.Get("limit")); err == nil && v > 0 && v < 500 {
		f.Limit = v
	}
	list, err := m.store.Interviews(r.Context(), f)
	if err != nil {
		httpx.StoreError(w, err, "interviews")
		return
	}
	if list == nil {
		list = []Interview{}
	}
	httpx.JSON(w, 200, list)
}

func (m *Module) getInterview(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "interview not found")
		return
	}
	iv, err := m.store.Interview(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "interview")
		return
	}
	httpx.JSON(w, 200, iv)
}

// interviewBody is the create/update payload. On update, omitted fields keep
// their current value.
type interviewBody struct {
	Title           *string `json:"title"`
	CandidateName   *string `json:"candidate_name"`
	CandidateEmail  *string `json:"candidate_email"`
	ConnectionID    *string `json:"connection_id"` // "" clears the link
	InterviewerName *string `json:"interviewer_name"`
	StartsAt        *string `json:"starts_at"`
	EndsAt          *string `json:"ends_at"`
	Location        *string `json:"location"`
	Status          *string `json:"status"`
	Notes           *string `json:"notes"`
}

// apply merges b into cur and validates the result.
func (m *Module) apply(r *http.Request, b interviewBody, cur InterviewInput) (InterviewInput, string) {
	set := func(dst *string, src *string) {
		if src != nil {
			*dst = strings.TrimSpace(*src)
		}
	}
	set(&cur.Title, b.Title)
	set(&cur.CandidateName, b.CandidateName)
	set(&cur.CandidateEmail, b.CandidateEmail)
	set(&cur.InterviewerName, b.InterviewerName)
	set(&cur.Location, b.Location)
	set(&cur.Status, b.Status)
	if b.Notes != nil {
		cur.Notes = *b.Notes
	}
	if b.ConnectionID != nil {
		if *b.ConnectionID == "" {
			cur.ConnectionID = nil
		} else {
			id := *b.ConnectionID
			if !httpx.ValidUUID(id) {
				return cur, "unknown interviewer calendar"
			}
			c, err := m.store.Connection(r.Context(), id)
			if err != nil {
				return cur, "unknown interviewer calendar"
			}
			cur.ConnectionID = &id
			cur.InterviewerName = c.PersonName
		}
	}
	for _, t := range []struct {
		src *string
		dst *time.Time
		key string
	}{{b.StartsAt, &cur.StartsAt, "starts_at"}, {b.EndsAt, &cur.EndsAt, "ends_at"}} {
		if t.src != nil {
			v, err := time.Parse(time.RFC3339, *t.src)
			if err != nil {
				return cur, t.key + " must be an RFC 3339 timestamp"
			}
			*t.dst = v
		}
	}

	switch {
	case cur.CandidateName == "" || len(cur.CandidateName) > 120:
		return cur, "candidate name is required (max 120 characters)"
	case cur.CandidateEmail != "" && !validEmail(cur.CandidateEmail):
		return cur, "candidate email looks invalid"
	case len(cur.Title) > 200 || len(cur.Location) > 500 || len(cur.InterviewerName) > 120 || len(cur.Notes) > 5000:
		return cur, "a field is too long"
	case cur.StartsAt.IsZero() || cur.EndsAt.IsZero():
		return cur, "start and end time are required"
	case !cur.EndsAt.After(cur.StartsAt):
		return cur, "the interview must end after it starts"
	case cur.EndsAt.Sub(cur.StartsAt) > 12*time.Hour:
		return cur, "an interview can be at most 12 hours long"
	case !statuses[cur.Status]:
		return cur, "unknown status"
	}
	if cur.Title == "" {
		cur.Title = "Interview: " + cur.CandidateName
	}
	return cur, ""
}

func validEmail(s string) bool {
	a, err := mail.ParseAddress(s)
	return err == nil && a.Address == s
}

func (m *Module) createInterview(w http.ResponseWriter, r *http.Request) {
	var b interviewBody
	if !httpx.Decode(w, r, &b) {
		return
	}
	in, problem := m.apply(r, b, InterviewInput{Status: "scheduled"})
	if problem != "" {
		httpx.Error(w, 400, problem)
		return
	}
	by := authz.FromContext(r.Context()).ID
	iv, err := m.store.CreateInterview(r.Context(), in, &by)
	if err != nil {
		httpx.StoreError(w, err, "interview")
		return
	}
	httpx.JSON(w, 201, iv)
}

func (m *Module) updateInterview(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "interview not found")
		return
	}
	var b interviewBody
	if !httpx.Decode(w, r, &b) {
		return
	}
	cur, err := m.store.Interview(r.Context(), id)
	if errors.Is(err, database.ErrNotFound) {
		httpx.Error(w, 404, "interview not found")
		return
	}
	if err != nil {
		httpx.StoreError(w, err, "interview")
		return
	}
	in, problem := m.apply(r, b, InterviewInput{
		Title: cur.Title, CandidateName: cur.CandidateName, CandidateEmail: cur.CandidateEmail,
		ConnectionID: cur.ConnectionID, InterviewerName: cur.InterviewerName, StartsAt: cur.StartsAt, EndsAt: cur.EndsAt,
		Location: cur.Location, Status: cur.Status, Notes: cur.Notes,
	})
	if problem != "" {
		httpx.Error(w, 400, problem)
		return
	}
	iv, err := m.store.UpdateInterview(r.Context(), id, in)
	if err != nil {
		httpx.StoreError(w, err, "interview")
		return
	}
	httpx.JSON(w, 200, iv)
}

func (m *Module) deleteInterview(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "interview not found")
		return
	}
	if err := m.store.DeleteInterview(r.Context(), id); err != nil {
		httpx.StoreError(w, err, "interview")
		return
	}
	httpx.NoContent(w)
}

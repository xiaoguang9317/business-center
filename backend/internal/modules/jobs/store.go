package jobs

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"businesscenter/internal/platform/database"
)

// Store is the Job Applications module's data access.
type Store struct{ db *database.DB }

func NewStore(db *database.DB) *Store { return &Store{db: db} }

// paletteSize must match the person palette in the frontend.
const paletteSize = 8

// ---- profiles ----

type ProfileMailbox struct {
	ID       string `json:"id"` // connection id
	Email    string `json:"email"`
	Provider string `json:"provider"`
	Status   string `json:"status"` // active | error | disconnected
}

// ExtensionKey describes a profile's browser-extension key (never the key itself).
type ExtensionKey struct {
	CreatedAt  time.Time  `json:"created_at"`
	LastUsedAt *time.Time `json:"last_used_at"`
}

type Profile struct {
	ID        string           `json:"id"`
	FullName  string           `json:"full_name"`
	Location  string           `json:"location"`
	Role      string           `json:"role"`
	Color     int              `json:"color"`
	Notes     string           `json:"notes"`
	Mailboxes []ProfileMailbox `json:"mailboxes"`
	Total     int              `json:"total"`     // applications, all time
	Last30    int              `json:"last_30"`   // applications in the last 30 days
	Stages    map[string]int   `json:"stages"`    // current stage → count (all time)
	Extension *ExtensionKey    `json:"extension"` // nil = no key yet
	PhotoID   *string          `json:"photo_id"`  // the candidate's photo (GET /api/images/{id}); nil = initials
	CreatedAt time.Time        `json:"created_at"`
}

func (s *Store) Profiles(ctx context.Context) ([]Profile, error) {
	rows, err := s.db.Query(ctx, `SELECT p.id, p.full_name, p.location, p.role, p.color, p.notes, p.created_at,
		p.ext_token_created_at, p.ext_last_used_at, p.photo_id,
		count(a.id), count(a.id) FILTER (WHERE a.occurred_at > now() - interval '30 days')
		FROM job_profiles p LEFT JOIN job_applications a ON a.profile_id = p.id
		GROUP BY p.id ORDER BY lower(p.full_name)`)
	if err != nil {
		return nil, err
	}
	ps, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (Profile, error) {
		var p Profile
		var keyAt, usedAt *time.Time
		err := r.Scan(&p.ID, &p.FullName, &p.Location, &p.Role, &p.Color, &p.Notes, &p.CreatedAt, &keyAt, &usedAt, &p.PhotoID, &p.Total, &p.Last30)
		if keyAt != nil {
			p.Extension = &ExtensionKey{CreatedAt: *keyAt, LastUsedAt: usedAt}
		}
		p.Mailboxes = []ProfileMailbox{}
		p.Stages = map[string]int{}
		for _, st := range stages {
			p.Stages[string(st)] = 0
		}
		return p, err
	})
	if err != nil {
		return nil, err
	}
	idx := map[string]int{}
	for i, p := range ps {
		idx[p.ID] = i
	}
	links, err := s.Links(ctx, "")
	if err != nil {
		return nil, err
	}
	for _, l := range links {
		if i, ok := idx[l.ProfileID]; ok {
			ps[i].Mailboxes = append(ps[i].Mailboxes, ProfileMailbox{ID: l.ConnectionID})
		}
	}
	srows, err := s.db.Query(ctx, `SELECT profile_id, stage, count(*) FROM job_applications GROUP BY 1, 2`)
	if err != nil {
		return nil, err
	}
	defer srows.Close()
	for srows.Next() {
		var pid, st string
		var n int
		if err := srows.Scan(&pid, &st, &n); err != nil {
			return nil, err
		}
		if i, ok := idx[pid]; ok {
			ps[i].Stages[st] = n
		}
	}
	return ps, srows.Err()
}

type ProfileInput struct {
	FullName, Location, Role, Notes string
	Color                           int
	MailboxIDs                      []string
}

// SaveProfile creates (id == "") or updates a profile and replaces its mailboxes.
func (s *Store) SaveProfile(ctx context.Context, id string, in ProfileInput, by *string) (string, error) {
	err := database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		if id == "" {
			if err := tx.QueryRow(ctx, `INSERT INTO job_profiles (full_name, location, role, notes, color, created_by)
				VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, in.FullName, in.Location, in.Role, in.Notes, in.Color, by).Scan(&id); err != nil {
				return database.MapErr(err)
			}
		} else if err := database.ExecOne(ctx, tx, `UPDATE job_profiles SET full_name = $2, location = $3, role = $4, notes = $5, color = $6,
			updated_at = now() WHERE id = $1`, id, in.FullName, in.Location, in.Role, in.Notes, in.Color); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `DELETE FROM job_profile_mailboxes WHERE profile_id = $1 AND NOT (connection_id = ANY($2::uuid[]))`, id, in.MailboxIDs); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO job_profile_mailboxes (profile_id, connection_id)
			SELECT $1, unnest($2::uuid[]) ON CONFLICT (profile_id, connection_id) DO NOTHING`, id, in.MailboxIDs); err != nil {
			return database.MapErr(err)
		}
		return nil
	})
	return id, err
}

func (s *Store) NextColor(ctx context.Context) int {
	var n int
	s.db.QueryRow(ctx, `SELECT count(*) FROM job_profiles`).Scan(&n)
	return n % paletteSize
}

func (s *Store) DeleteProfile(ctx context.Context, id string) error {
	return database.ExecOne(ctx, s.db, `DELETE FROM job_profiles WHERE id = $1`, id)
}

func (s *Store) ProfileExists(ctx context.Context, id string) bool {
	var ok bool
	s.db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM job_profiles WHERE id = $1)`, id).Scan(&ok)
	return ok
}

// ---- mailbox links ----

type Link struct{ ProfileID, ConnectionID string }

// Links lists profile mailboxes (profileID "" = all).
func (s *Store) Links(ctx context.Context, profileID string) ([]Link, error) {
	rows, err := s.db.Query(ctx, `SELECT profile_id, connection_id FROM job_profile_mailboxes
		WHERE $1 = '' OR profile_id::text = $1`, profileID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Link, error) {
		var l Link
		return l, r.Scan(&l.ProfileID, &l.ConnectionID)
	})
}

// ---- applications ----

type Application struct {
	ID          string    `json:"id"`
	ProfileID   string    `json:"profile_id"`
	ProfileName string    `json:"profile_name"`
	Color       int       `json:"color"`
	Stage       string    `json:"stage"`
	Company     string    `json:"company"`
	Title       string    `json:"title"`
	Source      string    `json:"source"`      // LinkedIn, Greenhouse, Other, Manual …
	SourceKind  string    `json:"source_kind"` // board | ats | other | manual | mail
	URL         string    `json:"url"`
	Domain      string    `json:"domain"`
	TLD         string    `json:"tld"`
	OccurredAt  time.Time `json:"occurred_at"`    // when it was applied (instant)
	AppliedTZ   string    `json:"applied_tz"`     // zone it was applied in: "America/Chicago" or "UTC-05:00"
	AppliedAt   string    `json:"applied_at"`     // "2026-10-15 14:32:05" in that zone
	AppliedOff  string    `json:"applied_offset"` // "-05:00"
	Subject     string    `json:"subject"`        // older, mail-detected entries
	From        string    `json:"from"`
	CreatedAt   time.Time `json:"created_at"`
	// RejectedStep is where a rejected application was turned down
	// (application | intro | tech | final); nil when not rejected or unknown.
	RejectedStep *string `json:"rejected_step"`
	ATSScore     *int    `json:"ats_score"` // the resume's ATS score, 0–100
	Industry     string  `json:"industry"`  // matched industry key ("" = not set)
	// AutoRejected: rejected automatically after two weeks without a response
	AutoRejected bool `json:"auto_rejected"`
}

const appCols = `a.id, a.profile_id, p.full_name, p.color, a.stage, a.company, a.title, a.source, a.source_kind, a.url, a.domain, a.tld,
	a.occurred_at, a.applied_tz, a.subject, a.from_addr, a.created_at, a.rejected_step, a.ats_score, a.industry, a.auto_rejected`

func scanApp(r pgx.Row) (Application, error) {
	var a Application
	err := r.Scan(&a.ID, &a.ProfileID, &a.ProfileName, &a.Color, &a.Stage, &a.Company, &a.Title, &a.Source, &a.SourceKind, &a.URL, &a.Domain, &a.TLD,
		&a.OccurredAt, &a.AppliedTZ, &a.Subject, &a.From, &a.CreatedAt, &a.RejectedStep, &a.ATSScore, &a.Industry, &a.AutoRejected)
	a.AppliedAt, a.AppliedOff = localTime(a.OccurredAt, a.AppliedTZ)
	return a, database.MapErr(err)
}

type AppFilter struct {
	ProfileID, Stage, Query, Source string
	RejectedStep                    string // only applications turned down at this step
	From, To                        *time.Time
	Limit, Offset                   int
}

func (s *Store) Applications(ctx context.Context, f AppFilter) ([]Application, int, error) {
	where := ` FROM job_applications a JOIN job_profiles p ON p.id = a.profile_id
		WHERE ($1 = '' OR a.profile_id::text = $1) AND ($2 = '' OR a.stage = $2)
		  AND ($3 = '' OR a.company ILIKE '%' || $3 || '%' OR a.title ILIKE '%' || $3 || '%' OR a.domain ILIKE '%' || $3 || '%' OR a.subject ILIKE '%' || $3 || '%')
		  AND ($4::timestamptz IS NULL OR a.occurred_at >= $4) AND ($5::timestamptz IS NULL OR a.occurred_at < $5)
		  AND ($6 = '' OR a.source = $6) AND ($7 = '' OR ($7 = 'no_response' AND a.auto_rejected) OR (a.rejected_step = $7 AND NOT a.auto_rejected))`
	args := []any{f.ProfileID, f.Stage, f.Query, f.From, f.To, f.Source, f.RejectedStep}
	var total int
	if err := s.db.QueryRow(ctx, `SELECT count(*)`+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.db.Query(ctx, `SELECT `+appCols+where+` ORDER BY a.occurred_at DESC LIMIT $8 OFFSET $9`, append(args, f.Limit, f.Offset)...)
	if err != nil {
		return nil, 0, err
	}
	list, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (Application, error) { return scanApp(r) })
	return list, total, err
}

func (s *Store) Application(ctx context.Context, id string) (Application, error) {
	return scanApp(s.db.QueryRow(ctx, `SELECT `+appCols+` FROM job_applications a JOIN job_profiles p ON p.id = a.profile_id WHERE a.id = $1`, id))
}

type AppInput struct {
	ProfileID, Stage, Company, Title, Source string
	OccurredAt                               time.Time
	TZ                                       string
	RejectedStep                             *string // only with Stage "rejected"
	ATSScore                                 *int
	Industry                                 string
}

// CreateApplication adds an application by hand and records its first stage.
func (s *Store) CreateApplication(ctx context.Context, in AppInput, by *string) (Application, error) {
	var id string
	err := database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		if err := tx.QueryRow(ctx, `INSERT INTO job_applications (profile_id, stage, company, title, source, source_kind, occurred_at, applied_tz, created_by, rejected_step, ats_score, industry)
			VALUES ($1, $2, $3, $4, $5, 'manual', $6, $7, $8, $9, $10, $11) RETURNING id`,
			in.ProfileID, in.Stage, in.Company, in.Title, in.Source, in.OccurredAt, in.TZ, by, in.RejectedStep, in.ATSScore, in.Industry).Scan(&id); err != nil {
			return database.MapErr(err)
		}
		// the history starts with the application itself; a later stage is a second step
		if err := addEvent(ctx, tx, id, nil, string(stageApplied), nil, in.OccurredAt, by); err != nil {
			return err
		}
		if in.Stage != string(stageApplied) {
			from := string(stageApplied)
			return addEvent(ctx, tx, id, &from, in.Stage, in.RejectedStep, time.Now(), by)
		}
		return nil
	})
	if err != nil {
		return Application{}, err
	}
	return s.Application(ctx, id)
}

// UpdateApplication saves an application; a stage change (or a new rejection
// step) is added to its history.
func (s *Store) UpdateApplication(ctx context.Context, id string, prev Application, in AppInput, by *string) (Application, error) {
	err := database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		if err := database.ExecOne(ctx, tx, `UPDATE job_applications SET profile_id = $2, stage = $3, company = $4, title = $5, source = $6, occurred_at = $7,
			applied_tz = $8, rejected_step = $9, ats_score = $10, industry = $11,
			auto_rejected = auto_rejected AND stage = $3 AND rejected_step IS NOT DISTINCT FROM $9 WHERE id = $1`,
			id, in.ProfileID, in.Stage, in.Company, in.Title, in.Source, in.OccurredAt, in.TZ, in.RejectedStep, in.ATSScore, in.Industry); err != nil {
			return err
		}
		stepChanged := in.Stage == string(stageRejected) && ptrStr(in.RejectedStep) != ptrStr(prev.RejectedStep)
		if in.Stage != prev.Stage || stepChanged {
			return addEvent(ctx, tx, id, &prev.Stage, in.Stage, in.RejectedStep, time.Now(), by)
		}
		return nil
	})
	if err != nil {
		return Application{}, err
	}
	return s.Application(ctx, id)
}

func ptrStr(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

func addEvent(ctx context.Context, tx pgx.Tx, appID string, from *string, to string, step *string, at time.Time, by *string) error {
	_, err := tx.Exec(ctx, `INSERT INTO job_application_events (application_id, from_stage, to_stage, rejected_step, at, created_by) VALUES ($1, $2, $3, $4, $5, $6)`,
		appID, from, to, step, at, by)
	return err
}

// AutoReject rejects applications still at "applied" that were made before
// cutoff and never changed since (an application moved back to "applied" by
// hand isn't touched again). Step: application review; marked automatic.
func (s *Store) AutoReject(ctx context.Context, cutoff time.Time) (int, error) {
	tag, err := s.db.Exec(ctx, `
		WITH stale AS (
			SELECT a.id FROM job_applications a
			WHERE a.stage = 'applied' AND a.occurred_at < $1
			  AND NOT EXISTS (SELECT 1 FROM job_application_events e WHERE e.application_id = a.id AND e.from_stage IS NOT NULL)
			FOR UPDATE SKIP LOCKED
		), upd AS (
			UPDATE job_applications a SET stage = 'rejected', rejected_step = 'application', auto_rejected = true
			FROM stale WHERE a.id = stale.id RETURNING a.id
		)
		INSERT INTO job_application_events (application_id, from_stage, to_stage, rejected_step, auto)
		SELECT id, 'applied', 'rejected', 'application', true FROM upd`, cutoff)
	if err != nil {
		return 0, err
	}
	return int(tag.RowsAffected()), nil
}

// Event is one step in an application's history.
type Event struct {
	FromStage    *string   `json:"from_stage"`
	ToStage      string    `json:"to_stage"`
	RejectedStep *string   `json:"rejected_step"`
	At           time.Time `json:"at"`
	By           string    `json:"by"`   // who changed it ("" = the browser extension or unknown)
	Auto         bool      `json:"auto"` // rejected automatically (no response for two weeks)
}

// History lists an application's stage changes, oldest first.
func (s *Store) History(ctx context.Context, id string) ([]Event, error) {
	rows, err := s.db.Query(ctx, `SELECT e.from_stage, e.to_stage, e.rejected_step, e.at, COALESCE(NULLIF(u.name, ''), u.username, ''), e.auto
		FROM job_application_events e LEFT JOIN users u ON u.id = e.created_by
		WHERE e.application_id = $1 ORDER BY e.at, e.id`, id)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Event, error) {
		var e Event
		return e, r.Scan(&e.FromStage, &e.ToStage, &e.RejectedStep, &e.At, &e.By, &e.Auto)
	})
}

func (s *Store) DeleteApplication(ctx context.Context, id string) error {
	return database.ExecOne(ctx, s.db, `DELETE FROM job_applications WHERE id = $1`, id)
}

// ---- browser extension ----

// Capture is an application reported by the extension.
type Capture struct {
	ProfileID, ExternalID, URL, Title string
	AppliedAt                         time.Time
	TZ                                string
	Src                               source
}

// AddCapture stores a captured application. Reporting the same generation
// id again returns the existing one (duplicate = true).
func (s *Store) AddCapture(ctx context.Context, c Capture) (Application, bool, error) {
	var ext *string
	if c.ExternalID != "" {
		ext = &c.ExternalID
	}
	var id string
	err := s.db.QueryRow(ctx, `INSERT INTO job_applications (profile_id, stage, company, title, source, source_kind, url, domain, tld, occurred_at, applied_tz, external_id)
		VALUES ($1, 'applied', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		ON CONFLICT (profile_id, external_id) WHERE external_id IS NOT NULL DO NOTHING RETURNING id`,
		c.ProfileID, c.Src.Company, c.Title, c.Src.Name, c.Src.Kind, c.URL, c.Src.Domain, c.Src.TLD, c.AppliedAt, c.TZ, ext).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		if err := s.db.QueryRow(ctx, `SELECT id FROM job_applications WHERE profile_id = $1 AND external_id = $2`, c.ProfileID, c.ExternalID).Scan(&id); err != nil {
			return Application{}, false, database.MapErr(err)
		}
		a, err := s.Application(ctx, id)
		return a, true, err
	}
	if err != nil {
		return Application{}, false, database.MapErr(err)
	}
	if _, err := s.db.Exec(ctx, `INSERT INTO job_application_events (application_id, to_stage, at) VALUES ($1, 'applied', $2)`, id, c.AppliedAt); err != nil {
		return Application{}, false, err
	}
	a, err := s.Application(ctx, id)
	return a, false, err
}

func (s *Store) SetExtToken(ctx context.Context, profileID string, hash []byte) error {
	return database.ExecOne(ctx, s.db, `UPDATE job_profiles SET ext_token_hash = $2, ext_token_created_at = now(), ext_last_used_at = NULL WHERE id = $1`, profileID, hash)
}

func (s *Store) ClearExtToken(ctx context.Context, profileID string) error {
	return database.ExecOne(ctx, s.db, `UPDATE job_profiles SET ext_token_hash = NULL, ext_token_created_at = NULL, ext_last_used_at = NULL WHERE id = $1`, profileID)
}

// ProfileByExtToken finds the profile for an extension key and records its use.
func (s *Store) ProfileByExtToken(ctx context.Context, hash []byte) (id, name, role string, err error) {
	err = s.db.QueryRow(ctx, `UPDATE job_profiles SET ext_last_used_at = now() WHERE ext_token_hash = $1 RETURNING id, full_name, role`, hash).Scan(&id, &name, &role)
	return id, name, role, database.MapErr(err)
}

// ---- dashboard ----

type DayCount struct {
	ProfileID string
	Day       time.Time
	Stage     string
	Count     int
}

// DailyCounts groups applications by profile, local day (when applied) and
// current stage. offsetMin is the viewer's UTC offset in minutes (east positive).
func (s *Store) DailyCounts(ctx context.Context, from time.Time, offsetMin int, ids []string) ([]DayCount, error) {
	rows, err := s.db.Query(ctx, `SELECT profile_id, ((occurred_at AT TIME ZONE 'UTC') + make_interval(mins => $2))::date AS day, stage, count(*)
		FROM job_applications WHERE occurred_at >= $1 AND ($3::uuid[] IS NULL OR profile_id = ANY($3)) GROUP BY 1, 2, 3`, from, offsetMin, ids)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (DayCount, error) {
		var d DayCount
		return d, r.Scan(&d.ProfileID, &d.Day, &d.Stage, &d.Count)
	})
}

// RejectedStepCount: rejected applications per profile and step ("" = step
// unknown, "no_response" = rejected automatically).
type RejectedStepCount struct {
	ProfileID string `json:"profile_id"`
	Step      string `json:"step"`
	Count     int    `json:"count"`
}

// RejectedSteps counts rejected applications since from by profile and the step they were turned down at.
func (s *Store) RejectedSteps(ctx context.Context, from time.Time, ids []string) ([]RejectedStepCount, error) {
	rows, err := s.db.Query(ctx, `SELECT profile_id, CASE WHEN auto_rejected THEN 'no_response' ELSE COALESCE(rejected_step, '') END, count(*) FROM job_applications
		WHERE stage = 'rejected' AND occurred_at >= $1 AND ($2::uuid[] IS NULL OR profile_id = ANY($2)) GROUP BY 1, 2`, from, ids)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (RejectedStepCount, error) {
		var c RejectedStepCount
		return c, r.Scan(&c.ProfileID, &c.Step, &c.Count)
	})
}

type SourceCount struct {
	Name        string `json:"name"`
	Kind        string `json:"kind"`
	TLD         string `json:"tld"` // set for "Other", which is grouped by domain ending
	Count       int    `json:"count"`
	Interviewed int    `json:"interviewed"` // now at an interview, technical or final round, or an offer
	Rejected    int    `json:"rejected"`    // now rejected (by the company, or automatically for no response)
}

// SourceCounts groups applications since from by source, with how many of them reached an interview or were rejected.
func (s *Store) SourceCounts(ctx context.Context, from time.Time, ids []string) ([]SourceCount, error) {
	// one row per site (hand-added LinkedIn entries count with captured ones);
	// "Other" splits by domain ending. min() prefers ats/board over manual/mail.
	rows, err := s.db.Query(ctx, `SELECT source, min(source_kind), CASE WHEN source_kind = 'other' THEN tld ELSE '' END AS t, count(*),
		count(*) FILTER (WHERE stage IN ('interview', 'tech', 'final', 'offer')), count(*) FILTER (WHERE stage = 'rejected')
		FROM job_applications WHERE occurred_at >= $1 AND ($2::uuid[] IS NULL OR profile_id = ANY($2))
		GROUP BY source, CASE WHEN source_kind = 'other' THEN tld ELSE '' END, source_kind = 'other' ORDER BY 4 DESC, 1`, from, ids)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (SourceCount, error) {
		var c SourceCount
		return c, r.Scan(&c.Name, &c.Kind, &c.TLD, &c.Count, &c.Interviewed, &c.Rejected)
	})
}

// AppliedTime is when (and in which zone) one application was made.
type AppliedTime struct {
	ProfileID string
	At        time.Time
	TZ        string
	Stage     string
}

// AppliedTimes lists applications made in [from, to) (instants), for the
// hour-of-day chart. ids nil = every profile.
func (s *Store) AppliedTimes(ctx context.Context, from, to time.Time, ids []string) ([]AppliedTime, error) {
	rows, err := s.db.Query(ctx, `SELECT profile_id, occurred_at, applied_tz, stage FROM job_applications
		WHERE occurred_at >= $1 AND occurred_at < $2 AND ($3::uuid[] IS NULL OR profile_id = ANY($3))`, from, to, ids)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (AppliedTime, error) {
		var a AppliedTime
		return a, r.Scan(&a.ProfileID, &a.At, &a.TZ, &a.Stage)
	})
}

// MatchGroup is the resume-match numbers for one industry-match answer
// ("matched_recent", "matched_other", "not_matched", "" = not set, or an
// earlier industry name): how many applications, how many have an ATS score,
// and the sum of those scores.
type MatchGroup struct {
	Match    string `json:"match"`
	Count    int    `json:"count"`
	Scored   int    `json:"scored"`
	ScoreSum int    `json:"score_sum"`
}

// MatchGroups groups applications since from that have an ATS score or an
// industry match recorded (both are set when an application reaches an
// interview) by their industry-match answer.
func (s *Store) MatchGroups(ctx context.Context, from time.Time, ids []string) ([]MatchGroup, error) {
	rows, err := s.db.Query(ctx, `SELECT industry, count(*), count(ats_score), COALESCE(sum(ats_score), 0)::int FROM job_applications
		WHERE occurred_at >= $1 AND ($2::uuid[] IS NULL OR profile_id = ANY($2)) AND (ats_score IS NOT NULL OR industry <> '')
		GROUP BY industry ORDER BY 2 DESC`, from, ids)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (MatchGroup, error) {
		var g MatchGroup
		return g, r.Scan(&g.Match, &g.Count, &g.Scored, &g.ScoreSum)
	})
}

// ResponseRow is one application with its region and first answer.
type ResponseRow struct {
	Region       string
	At           time.Time  // applied
	Stage        string     // where it stands now
	AutoRejected bool       // rejected automatically: no answer
	AnsweredAt   *time.Time // the first change by hand to an interview stage or a rejection
	AnsweredTo   string     // that change's stage
}

// ResponseRows lists applications made in [from, to) (instants) by profiles
// with a region, each with its first answer: the first stage change made by
// hand to an interview stage or to rejected (automatic rejections don't count).
func (s *Store) ResponseRows(ctx context.Context, from, to time.Time) ([]ResponseRow, error) {
	rows, err := s.db.Query(ctx, `SELECT p.location, a.occurred_at, a.stage, a.auto_rejected, r.at, COALESCE(r.to_stage, '')
		FROM job_applications a JOIN job_profiles p ON p.id = a.profile_id
		LEFT JOIN LATERAL (
			SELECT e.at, e.to_stage FROM job_application_events e
			WHERE e.application_id = a.id AND e.from_stage IS NOT NULL AND NOT e.auto AND e.to_stage <> 'applied'
			ORDER BY e.at, e.id LIMIT 1
		) r ON true
		WHERE a.occurred_at >= $1 AND a.occurred_at < $2 AND p.location <> ''`, from, to)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (ResponseRow, error) {
		var x ResponseRow
		return x, r.Scan(&x.Region, &x.At, &x.Stage, &x.AutoRejected, &x.AnsweredAt, &x.AnsweredTo)
	})
}

// SetProfilePhoto sets (or with nil clears) a profile's photo and returns the previous one.
func (s *Store) SetProfilePhoto(ctx context.Context, id string, imageID *string) (*string, error) {
	var old *string
	err := s.db.QueryRow(ctx, `WITH prev AS (SELECT photo_id FROM job_profiles WHERE id = $1)
		UPDATE job_profiles SET photo_id = $2 WHERE id = $1 RETURNING (SELECT photo_id FROM prev)`, id, imageID).Scan(&old)
	return old, database.MapErr(err)
}

// ProfilePhoto is a profile's photo id (nil: none, or no such profile).
func (s *Store) ProfilePhoto(ctx context.Context, id string) *string {
	var photo *string
	s.db.QueryRow(ctx, `SELECT photo_id FROM job_profiles WHERE id = $1`, id).Scan(&photo)
	return photo
}

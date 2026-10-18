package calls

import (
	"context"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"businesscenter/internal/platform/database"
)

// Store is the Call Manager's data access.
type Store struct{ db *database.DB }

func NewStore(db *database.DB) *Store { return &Store{db: db} }

// paletteSize must match the person palette in the frontend.
const paletteSize = 8

// ---- connections ----

type Connection struct {
	ID           string     `json:"id"`
	Provider     string     `json:"provider"` // google | microsoft | imap
	PersonName   string     `json:"person_name"`
	Email        string     `json:"email"`
	Calendar     bool       `json:"calendar"` // the calendar is shared (false: mailbox only)
	Mail         bool       `json:"mail"`     // read-only mail access (Gmail, Outlook, IMAP)
	Server       string     `json:"server"`   // IMAP host:port
	Color        int        `json:"color"`
	Status       string     `json:"status"` // active | error
	LastError    string     `json:"last_error"`
	LastSyncedAt *time.Time `json:"last_synced_at"`
	ConnectedAt  time.Time  `json:"connected_at"`
	Credentials  []byte     `json:"-"`        // sealed refresh token, or IMAP login JSON
	PhotoID      *string    `json:"photo_id"` // the person's photo (GET /api/images/{id}); nil = initials
}

const connCols = `id, provider, person_name, email, calendar, mail, server, color, status, last_error, last_synced_at, connected_at, credentials, photo_id`

func scanConn(r pgx.Row) (Connection, error) {
	var c Connection
	err := r.Scan(&c.ID, &c.Provider, &c.PersonName, &c.Email, &c.Calendar, &c.Mail, &c.Server, &c.Color, &c.Status, &c.LastError, &c.LastSyncedAt, &c.ConnectedAt, &c.Credentials, &c.PhotoID)
	return c, database.MapErr(err)
}

func (s *Store) Connections(ctx context.Context) ([]Connection, error) {
	rows, err := s.db.Query(ctx, `SELECT `+connCols+` FROM calendar_connections ORDER BY lower(person_name)`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Connection, error) { return scanConn(r) })
}

func (s *Store) Connection(ctx context.Context, id string) (Connection, error) {
	return scanConn(s.db.QueryRow(ctx, `SELECT `+connCols+` FROM calendar_connections WHERE id = $1`, id))
}

// NewConnection is an authorised calendar and/or mailbox.
type NewConnection struct {
	Provider, PersonName, Email, AccountID string
	Credentials                            []byte // sealed
	Calendar, Mail                         bool
	Server                                 string
	By                                     *string
}

// UpsertConnection stores a newly authorised account. Reconnecting the same
// account (same provider + account id) updates it instead of adding a duplicate.
func (s *Store) UpsertConnection(ctx context.Context, n NewConnection) (string, error) {
	var id string
	err := s.db.QueryRow(ctx, `
		INSERT INTO calendar_connections (provider, person_name, email, account_id, credentials, calendar, mail, server, connected_by, color)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, (SELECT count(*) FROM calendar_connections) % $10)
		ON CONFLICT (provider, account_id) DO UPDATE SET
			email = EXCLUDED.email, credentials = EXCLUDED.credentials, calendar = EXCLUDED.calendar, mail = EXCLUDED.mail,
			server = EXCLUDED.server, status = 'active', last_error = '', connected_at = now()
		RETURNING id`, n.Provider, n.PersonName, n.Email, n.AccountID, n.Credentials, n.Calendar, n.Mail, n.Server, n.By, paletteSize).Scan(&id)
	return id, database.MapErr(err)
}

// UpdateCredentials saves a rotated refresh token (Microsoft rotates them).
func (s *Store) UpdateCredentials(ctx context.Context, id string, sealed []byte) error {
	return database.ExecOne(ctx, s.db, `UPDATE calendar_connections SET credentials = $2 WHERE id = $1`, id, sealed)
}

func (s *Store) UpdateConnection(ctx context.Context, id, personName string, color int) error {
	return database.ExecOne(ctx, s.db, `UPDATE calendar_connections SET person_name = $2, color = $3 WHERE id = $1`, id, personName, color)
}

func (s *Store) DeleteConnection(ctx context.Context, id string) error {
	return database.ExecOne(ctx, s.db, `DELETE FROM calendar_connections WHERE id = $1`, id)
}

// MarkProviderStale flags every connection of a provider, e.g. after its OAuth client changed.
func (s *Store) MarkProviderStale(ctx context.Context, provider, reason string) {
	s.db.Exec(ctx, `UPDATE calendar_connections SET status = 'error', last_error = $2 WHERE provider = $1`, provider, reason)
}

// MarkSync records the outcome of the latest calendar fetch.
func (s *Store) MarkSync(ctx context.Context, id string, syncErr error) {
	if syncErr == nil {
		s.db.Exec(ctx, `UPDATE calendar_connections SET status = 'active', last_error = '', last_synced_at = now() WHERE id = $1`, id)
		return
	}
	s.db.Exec(ctx, `UPDATE calendar_connections SET status = 'error', last_error = $2 WHERE id = $1`, id, syncErr.Error())
}

// ---- invites ----

type Invite struct {
	ID           string     `json:"id"`
	PersonName   string     `json:"person_name"`
	EmailHint    string     `json:"email_hint"`
	CreatedAt    time.Time  `json:"created_at"`
	ExpiresAt    time.Time  `json:"expires_at"`
	UsedAt       *time.Time `json:"used_at"`
	CreatedBy    string     `json:"created_by"` // username
	WantCalendar bool       `json:"want_calendar"`
	WantMail     bool       `json:"want_mail"`
	TokenSealed  []byte     `json:"-"`
	StateExpiry  *time.Time `json:"-"`
	Provider     *string    `json:"-"` // provider picked when the flow started
}

const inviteCols = `i.id, i.person_name, i.email_hint, i.created_at, i.expires_at, i.used_at, COALESCE(u.username, ''), i.want_calendar, i.want_mail, i.token_sealed, i.state_expires_at, i.oauth_provider`

func scanInvite(r pgx.Row) (Invite, error) {
	var i Invite
	err := r.Scan(&i.ID, &i.PersonName, &i.EmailHint, &i.CreatedAt, &i.ExpiresAt, &i.UsedAt, &i.CreatedBy, &i.WantCalendar, &i.WantMail, &i.TokenSealed, &i.StateExpiry, &i.Provider)
	return i, database.MapErr(err)
}

func (s *Store) CreateInvite(ctx context.Context, tokenHash, tokenSealed []byte, personName, emailHint string, want wants, self bool, by *string, expires time.Time) (Invite, error) {
	var id string
	err := s.db.QueryRow(ctx, `INSERT INTO calendar_invites (token_hash, token_sealed, person_name, email_hint, want_calendar, want_mail, is_self, created_by, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`, tokenHash, tokenSealed, personName, emailHint, want.Calendar, want.Mail, self, by, expires).Scan(&id)
	if err != nil {
		return Invite{}, database.MapErr(err)
	}
	return scanInvite(s.db.QueryRow(ctx, `SELECT `+inviteCols+` FROM calendar_invites i LEFT JOIN users u ON u.id = i.created_by WHERE i.id = $1`, id))
}

// PendingInvites are unused and unexpired.
func (s *Store) PendingInvites(ctx context.Context) ([]Invite, error) {
	rows, err := s.db.Query(ctx, `SELECT `+inviteCols+` FROM calendar_invites i LEFT JOIN users u ON u.id = i.created_by
		WHERE i.used_at IS NULL AND i.expires_at > now() AND NOT i.is_self ORDER BY i.created_at DESC`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Invite, error) { return scanInvite(r) })
}

func (s *Store) InviteByTokenHash(ctx context.Context, hash []byte) (Invite, error) {
	return scanInvite(s.db.QueryRow(ctx, `SELECT `+inviteCols+` FROM calendar_invites i LEFT JOIN users u ON u.id = i.created_by WHERE i.token_hash = $1`, hash))
}

func (s *Store) InviteByState(ctx context.Context, state string) (Invite, error) {
	return scanInvite(s.db.QueryRow(ctx, `SELECT `+inviteCols+` FROM calendar_invites i LEFT JOIN users u ON u.id = i.created_by WHERE i.oauth_state = $1`, state))
}

func (s *Store) SetInviteState(ctx context.Context, id, state, provider string, expires time.Time) error {
	return database.ExecOne(ctx, s.db, `UPDATE calendar_invites SET oauth_state = $2, oauth_provider = $3, state_expires_at = $4 WHERE id = $1`, id, state, provider, expires)
}

func (s *Store) MarkInviteUsed(ctx context.Context, id, connectionID string) error {
	return database.ExecOne(ctx, s.db, `UPDATE calendar_invites SET used_at = now(), connection_id = $2, oauth_state = NULL WHERE id = $1`, id, connectionID)
}

func (s *Store) DeleteInvite(ctx context.Context, id string) error {
	return database.ExecOne(ctx, s.db, `DELETE FROM calendar_invites WHERE id = $1 AND used_at IS NULL`, id)
}

// ---- interviews ----

type Interview struct {
	ID              string    `json:"id"`
	Title           string    `json:"title"`
	CandidateName   string    `json:"candidate_name"`
	CandidateEmail  string    `json:"candidate_email"`
	ConnectionID    *string   `json:"connection_id"`
	InterviewerName string    `json:"interviewer_name"` // connection's person name when linked
	Color           *int      `json:"color"`            // linked person's color
	StartsAt        time.Time `json:"starts_at"`
	EndsAt          time.Time `json:"ends_at"`
	Location        string    `json:"location"`
	Status          string    `json:"status"`
	Notes           string    `json:"notes"`
	CreatedBy       string    `json:"created_by"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

const interviewCols = `iv.id, iv.title, iv.candidate_name, iv.candidate_email, iv.connection_id,
	COALESCE(c.person_name, iv.interviewer_name), c.color, iv.starts_at, iv.ends_at, iv.location, iv.status, iv.notes,
	COALESCE(u.username, ''), iv.created_at, iv.updated_at`

const interviewFrom = ` FROM interviews iv
	LEFT JOIN calendar_connections c ON c.id = iv.connection_id
	LEFT JOIN users u ON u.id = iv.created_by `

func scanInterview(r pgx.Row) (Interview, error) {
	var iv Interview
	err := r.Scan(&iv.ID, &iv.Title, &iv.CandidateName, &iv.CandidateEmail, &iv.ConnectionID, &iv.InterviewerName, &iv.Color,
		&iv.StartsAt, &iv.EndsAt, &iv.Location, &iv.Status, &iv.Notes, &iv.CreatedBy, &iv.CreatedAt, &iv.UpdatedAt)
	return iv, database.MapErr(err)
}

type InterviewFilter struct {
	From, To     *time.Time
	Status       string
	Query        string
	ConnectionID string
	Limit        int
}

func (s *Store) Interviews(ctx context.Context, f InterviewFilter) ([]Interview, error) {
	q := strings.TrimSpace(f.Query)
	rows, err := s.db.Query(ctx, `SELECT `+interviewCols+interviewFrom+`
		WHERE ($1::timestamptz IS NULL OR iv.ends_at > $1)
		  AND ($2::timestamptz IS NULL OR iv.starts_at < $2)
		  AND ($3 = '' OR iv.status = $3)
		  AND ($4 = '' OR iv.candidate_name ILIKE '%' || $4 || '%' OR iv.candidate_email ILIKE '%' || $4 || '%'
		       OR iv.title ILIKE '%' || $4 || '%' OR COALESCE(c.person_name, iv.interviewer_name) ILIKE '%' || $4 || '%')
		  AND ($5 = '' OR iv.connection_id::text = $5)
		ORDER BY iv.starts_at LIMIT $6`, f.From, f.To, f.Status, q, f.ConnectionID, f.Limit)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Interview, error) { return scanInterview(r) })
}

func (s *Store) Interview(ctx context.Context, id string) (Interview, error) {
	return scanInterview(s.db.QueryRow(ctx, `SELECT `+interviewCols+interviewFrom+` WHERE iv.id = $1`, id))
}

// InterviewInput is the editable part of an interview.
type InterviewInput struct {
	Title           string
	CandidateName   string
	CandidateEmail  string
	ConnectionID    *string
	InterviewerName string
	StartsAt        time.Time
	EndsAt          time.Time
	Location        string
	Status          string
	Notes           string
}

func (s *Store) CreateInterview(ctx context.Context, in InterviewInput, by *string) (Interview, error) {
	var id string
	err := s.db.QueryRow(ctx, `INSERT INTO interviews
		(title, candidate_name, candidate_email, connection_id, interviewer_name, starts_at, ends_at, location, status, notes, created_by)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
		in.Title, in.CandidateName, in.CandidateEmail, in.ConnectionID, in.InterviewerName, in.StartsAt, in.EndsAt,
		in.Location, in.Status, in.Notes, by).Scan(&id)
	if err != nil {
		return Interview{}, database.MapErr(err)
	}
	return s.Interview(ctx, id)
}

func (s *Store) UpdateInterview(ctx context.Context, id string, in InterviewInput) (Interview, error) {
	err := database.ExecOne(ctx, s.db, `UPDATE interviews SET title=$2, candidate_name=$3, candidate_email=$4, connection_id=$5,
		interviewer_name=$6, starts_at=$7, ends_at=$8, location=$9, status=$10, notes=$11, updated_at=now() WHERE id=$1`,
		id, in.Title, in.CandidateName, in.CandidateEmail, in.ConnectionID, in.InterviewerName, in.StartsAt, in.EndsAt,
		in.Location, in.Status, in.Notes)
	if err != nil {
		return Interview{}, err
	}
	return s.Interview(ctx, id)
}

func (s *Store) DeleteInterview(ctx context.Context, id string) error {
	return database.ExecOne(ctx, s.db, `DELETE FROM interviews WHERE id = $1`, id)
}

type Stats struct {
	Today       int         `json:"today"`
	ThisWeek    int         `json:"this_week"`
	Connections int         `json:"connections"`
	Failing     int         `json:"failing_connections"`
	Upcoming    []Interview `json:"upcoming"`
	// calendar events from connected calendars (filled in by the handler)
	MeetingsToday int             `json:"meetings_today"`
	MeetingsWeek  int             `json:"meetings_week"`
	Agenda        []ScheduleEvent `json:"agenda"` // next events and interviews, soonest first
	PeopleToday   []PersonCount   `json:"people_today"`
}

// PersonCount is how many interviews a connected person has today.
type PersonCount struct {
	ConnectionID string `json:"connection_id"`
	Person       string `json:"person"`
	Color        int    `json:"color"`
	Count        int    `json:"count"`
}

// Stats counts scheduled interviews; "today"/"week" use the caller's day boundaries.
func (s *Store) Stats(ctx context.Context, dayStart, dayEnd, weekEnd time.Time) (Stats, error) {
	var st Stats
	err := s.db.QueryRow(ctx, `SELECT
		(SELECT count(*) FROM interviews WHERE status = 'scheduled' AND starts_at >= $1 AND starts_at < $2),
		(SELECT count(*) FROM interviews WHERE status = 'scheduled' AND starts_at >= $1 AND starts_at < $3),
		(SELECT count(*) FROM calendar_connections WHERE calendar),
		(SELECT count(*) FROM calendar_connections WHERE calendar AND status = 'error')`, dayStart, dayEnd, weekEnd).
		Scan(&st.Today, &st.ThisWeek, &st.Connections, &st.Failing)
	if err != nil {
		return st, err
	}
	now := time.Now()
	st.Upcoming, err = s.Interviews(ctx, InterviewFilter{From: &now, Status: "scheduled", Limit: 5})
	if st.Upcoming == nil {
		st.Upcoming = []Interview{}
	}
	return st, err
}

// SetConnectionPhoto sets (or with nil clears) a person's photo and returns the previous one.
func (s *Store) SetConnectionPhoto(ctx context.Context, id string, imageID *string) (*string, error) {
	var old *string
	err := s.db.QueryRow(ctx, `WITH prev AS (SELECT photo_id FROM calendar_connections WHERE id = $1)
		UPDATE calendar_connections SET photo_id = $2 WHERE id = $1 RETURNING (SELECT photo_id FROM prev)`, id, imageID).Scan(&old)
	return old, database.MapErr(err)
}

package jobs

import (
	"context"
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
	ID           string     `json:"id"` // connection id
	Email        string     `json:"email"`
	Provider     string     `json:"provider"`
	Status       string     `json:"status"` // active | error | disconnected
	LastSyncedAt *time.Time `json:"last_synced_at"`
	LastError    string     `json:"last_error"`
}

type Profile struct {
	ID        string           `json:"id"`
	FullName  string           `json:"full_name"`
	Location  string           `json:"location"`
	Role      string           `json:"role"`
	Color     int              `json:"color"`
	Notes     string           `json:"notes"`
	Mailboxes []ProfileMailbox `json:"mailboxes"`
	Applied   int              `json:"applied"`    // all time
	Applied30 int              `json:"applied_30"` // last 30 days
	Interview int              `json:"interview"`
	Rejected  int              `json:"rejected"`
	Offer     int              `json:"offer"`
	CreatedAt time.Time        `json:"created_at"`
}

func (s *Store) Profiles(ctx context.Context) ([]Profile, error) {
	rows, err := s.db.Query(ctx, `SELECT p.id, p.full_name, p.location, p.role, p.color, p.notes, p.created_at,
		count(*) FILTER (WHERE a.stage = 'applied'),
		count(*) FILTER (WHERE a.stage = 'applied' AND a.occurred_at > now() - interval '30 days'),
		count(*) FILTER (WHERE a.stage = 'interview'),
		count(*) FILTER (WHERE a.stage = 'rejected'),
		count(*) FILTER (WHERE a.stage = 'offer')
		FROM job_profiles p LEFT JOIN job_applications a ON a.profile_id = p.id
		GROUP BY p.id ORDER BY lower(p.full_name)`)
	if err != nil {
		return nil, err
	}
	ps, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (Profile, error) {
		var p Profile
		err := r.Scan(&p.ID, &p.FullName, &p.Location, &p.Role, &p.Color, &p.Notes, &p.CreatedAt, &p.Applied, &p.Applied30, &p.Interview, &p.Rejected, &p.Offer)
		p.Mailboxes = []ProfileMailbox{}
		return p, err
	})
	if err != nil {
		return nil, err
	}
	links, err := s.Links(ctx, "")
	if err != nil {
		return nil, err
	}
	idx := map[string]int{}
	for i, p := range ps {
		idx[p.ID] = i
	}
	for _, l := range links {
		if i, ok := idx[l.ProfileID]; ok {
			ps[i].Mailboxes = append(ps[i].Mailboxes, ProfileMailbox{ID: l.ConnectionID, LastSyncedAt: l.LastSyncedAt, LastError: l.LastError})
		}
	}
	return ps, nil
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
		// keep sync state for mailboxes that stay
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

type Link struct {
	ProfileID, ConnectionID string
	LastSyncedAt            *time.Time
	LastError               string
}

// Links lists profile mailboxes (profileID "" = all).
func (s *Store) Links(ctx context.Context, profileID string) ([]Link, error) {
	rows, err := s.db.Query(ctx, `SELECT profile_id, connection_id, last_synced_at, last_error FROM job_profile_mailboxes
		WHERE $1 = '' OR profile_id::text = $1`, profileID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Link, error) {
		var l Link
		return l, r.Scan(&l.ProfileID, &l.ConnectionID, &l.LastSyncedAt, &l.LastError)
	})
}

// MarkSynced records a mailbox sync; on failure the previous sync time stays.
func (s *Store) MarkSynced(ctx context.Context, profileID, connectionID string, at time.Time, syncErr error) {
	if syncErr != nil {
		s.db.Exec(ctx, `UPDATE job_profile_mailboxes SET last_error = $3 WHERE profile_id = $1 AND connection_id = $2`, profileID, connectionID, syncErr.Error())
		return
	}
	s.db.Exec(ctx, `UPDATE job_profile_mailboxes SET last_synced_at = $3, last_error = '' WHERE profile_id = $1 AND connection_id = $2`, profileID, connectionID, at)
}

// ---- applications ----

type Application struct {
	ID           string    `json:"id"`
	ProfileID    string    `json:"profile_id"`
	ProfileName  string    `json:"profile_name"`
	Color        int       `json:"color"`
	Stage        string    `json:"stage"`
	Company      string    `json:"company"`
	Title        string    `json:"title"`
	Source       string    `json:"source"`
	OccurredAt   time.Time `json:"occurred_at"`
	ConnectionID *string   `json:"connection_id"` // set when found in a mailbox
	MessageID    *string   `json:"message_id"`
	Subject      string    `json:"subject"`
	From         string    `json:"from"`
	CreatedAt    time.Time `json:"created_at"`
}

const appCols = `a.id, a.profile_id, p.full_name, p.color, a.stage, a.company, a.title, a.source, a.occurred_at,
	a.connection_id, a.message_id, a.subject, a.from_addr, a.created_at`

func scanApp(r pgx.Row) (Application, error) {
	var a Application
	err := r.Scan(&a.ID, &a.ProfileID, &a.ProfileName, &a.Color, &a.Stage, &a.Company, &a.Title, &a.Source, &a.OccurredAt,
		&a.ConnectionID, &a.MessageID, &a.Subject, &a.From, &a.CreatedAt)
	return a, database.MapErr(err)
}

type AppFilter struct {
	ProfileID, Stage, Query string
	From, To                *time.Time
	Limit, Offset           int
}

func (s *Store) Applications(ctx context.Context, f AppFilter) ([]Application, int, error) {
	where := ` FROM job_applications a JOIN job_profiles p ON p.id = a.profile_id
		WHERE ($1 = '' OR a.profile_id::text = $1) AND ($2 = '' OR a.stage = $2)
		  AND ($3 = '' OR a.company ILIKE '%' || $3 || '%' OR a.title ILIKE '%' || $3 || '%' OR a.subject ILIKE '%' || $3 || '%')
		  AND ($4::timestamptz IS NULL OR a.occurred_at >= $4) AND ($5::timestamptz IS NULL OR a.occurred_at < $5)`
	var total int
	if err := s.db.QueryRow(ctx, `SELECT count(*)`+where, f.ProfileID, f.Stage, f.Query, f.From, f.To).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.db.Query(ctx, `SELECT `+appCols+where+` ORDER BY a.occurred_at DESC LIMIT $6 OFFSET $7`,
		f.ProfileID, f.Stage, f.Query, f.From, f.To, f.Limit, f.Offset)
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
	ConnectionID, MessageID                  *string
	Subject, From                            string
}

// AddFound stores an application found in a mailbox; false if it was already known.
func (s *Store) AddFound(ctx context.Context, in AppInput) (bool, error) {
	tag, err := s.db.Exec(ctx, `INSERT INTO job_applications (profile_id, stage, company, title, source, occurred_at, connection_id, message_id, subject, from_addr)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (connection_id, message_id) DO NOTHING`,
		in.ProfileID, in.Stage, in.Company, in.Title, in.Source, in.OccurredAt, in.ConnectionID, in.MessageID, in.Subject, in.From)
	return tag.RowsAffected() == 1, database.MapErr(err)
}

func (s *Store) CreateApplication(ctx context.Context, in AppInput, by *string) (Application, error) {
	var id string
	err := s.db.QueryRow(ctx, `INSERT INTO job_applications (profile_id, stage, company, title, source, occurred_at, created_by)
		VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`, in.ProfileID, in.Stage, in.Company, in.Title, in.Source, in.OccurredAt, by).Scan(&id)
	if err != nil {
		return Application{}, database.MapErr(err)
	}
	return s.Application(ctx, id)
}

func (s *Store) UpdateApplication(ctx context.Context, id string, in AppInput) (Application, error) {
	if err := database.ExecOne(ctx, s.db, `UPDATE job_applications SET profile_id = $2, stage = $3, company = $4, title = $5, source = $6, occurred_at = $7
		WHERE id = $1`, id, in.ProfileID, in.Stage, in.Company, in.Title, in.Source, in.OccurredAt); err != nil {
		return Application{}, err
	}
	return s.Application(ctx, id)
}

func (s *Store) DeleteApplication(ctx context.Context, id string) error {
	return database.ExecOne(ctx, s.db, `DELETE FROM job_applications WHERE id = $1`, id)
}

// ---- dashboard ----

type DayCount struct {
	ProfileID string
	Day       time.Time
	Stage     string
	Count     int
}

// DailyCounts groups applications by profile, local day and stage.
// offsetMin is the viewer's UTC offset in minutes (east positive).
func (s *Store) DailyCounts(ctx context.Context, from time.Time, offsetMin int) ([]DayCount, error) {
	rows, err := s.db.Query(ctx, `SELECT profile_id, ((occurred_at AT TIME ZONE 'UTC') + make_interval(mins => $2))::date AS day, stage, count(*)
		FROM job_applications WHERE occurred_at >= $1 GROUP BY 1, 2, 3`, from, offsetMin)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (DayCount, error) {
		var d DayCount
		return d, r.Scan(&d.ProfileID, &d.Day, &d.Stage, &d.Count)
	})
}

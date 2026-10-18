package tickets

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"businesscenter/internal/platform/database"
)

type Store struct{ db *database.DB }

func NewStore(db *database.DB) *Store { return &Store{db: db} }

type Ticket struct {
	ID          string     `json:"id"`
	Period      string     `json:"period"`
	PeriodStart string     `json:"period_start"` // YYYY-MM-DD
	Title       string     `json:"title"`
	Notes       string     `json:"notes"`
	Status      string     `json:"status"`
	Priority    string     `json:"priority"`
	Tag         string     `json:"tag"`
	DoneAt      *time.Time `json:"done_at"`
	CreatedAt   time.Time  `json:"created_at"`
	ImageIDs    []string   `json:"image_ids"` // attached images (GET /api/images/{id}), in order
}

type Input struct {
	Period      string    `json:"period"`
	PeriodStart string    `json:"period_start"`
	Title       string    `json:"title"`
	Notes       string    `json:"notes"`
	Status      string    `json:"status"`
	Priority    string    `json:"priority"`
	Tag         string    `json:"tag"`
	start       time.Time // PeriodStart, parsed and aligned
}

const cols = `id, period, to_char(period_start, 'YYYY-MM-DD'), title, notes, status, priority, tag, done_at, created_at, image_ids::text[]`

func scan(r pgx.Row) (Ticket, error) {
	var t Ticket
	err := r.Scan(&t.ID, &t.Period, &t.PeriodStart, &t.Title, &t.Notes, &t.Status, &t.Priority, &t.Tag, &t.DoneAt, &t.CreatedAt, &t.ImageIDs)
	return t, err
}

// List returns the tickets of one period, in their order.
func (s *Store) List(ctx context.Context, userID, period string, start time.Time) ([]Ticket, error) {
	rows, err := s.db.Query(ctx, `SELECT `+cols+` FROM tickets
		WHERE user_id = $1 AND period = $2 AND period_start = $3
		ORDER BY position, created_at`, userID, period, start)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Ticket, error) { return scan(r) })
}

type Counts struct {
	Start string `json:"start"`
	Total int    `json:"total"`
	Doing int    `json:"doing"`
	Done  int    `json:"done"`
}

// Count tallies one period's tickets by status.
func (s *Store) Count(ctx context.Context, userID, period string, start time.Time) (Counts, error) {
	c := Counts{Start: start.Format(time.DateOnly)}
	err := s.db.QueryRow(ctx, `SELECT count(*), count(*) FILTER (WHERE status = 'doing'), count(*) FILTER (WHERE status = 'done')
		FROM tickets WHERE user_id = $1 AND period = $2 AND period_start = $3`, userID, period, start).Scan(&c.Total, &c.Doing, &c.Done)
	return c, err
}

// Tags are the labels the user has used, most used first.
func (s *Store) Tags(ctx context.Context, userID string) ([]string, error) {
	rows, err := s.db.Query(ctx, `SELECT tag FROM tickets WHERE user_id = $1 AND tag <> ''
		GROUP BY tag ORDER BY count(*) DESC, tag LIMIT 50`, userID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[string])
}

func (s *Store) Get(ctx context.Context, userID, id string) (Ticket, error) {
	t, err := scan(s.db.QueryRow(ctx, `SELECT `+cols+` FROM tickets WHERE user_id = $1 AND id = $2`, userID, id))
	return t, database.MapErr(err)
}

// Create adds a ticket at the end of its period.
func (s *Store) Create(ctx context.Context, userID string, in Input) (Ticket, error) {
	t, err := scan(s.db.QueryRow(ctx, `
		INSERT INTO tickets (user_id, period, period_start, title, notes, status, priority, tag, done_at, position)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $6 = 'done' THEN now() END,
		        COALESCE((SELECT max(position) + 1 FROM tickets WHERE user_id = $1 AND period = $2 AND period_start = $3), 0))
		RETURNING `+cols, userID, in.Period, in.start, in.Title, in.Notes, in.Status, in.Priority, in.Tag))
	return t, database.MapErr(err)
}

// Update saves a ticket; moving it to another period puts it at that period's end.
func (s *Store) Update(ctx context.Context, userID, id string, in Input) (Ticket, error) {
	t, err := scan(s.db.QueryRow(ctx, `
		UPDATE tickets t SET
			title = $5, notes = $6, status = $7, priority = $8, tag = $9,
			done_at = CASE WHEN $7 = 'done' THEN COALESCE(t.done_at, now()) END,
			position = CASE WHEN t.period = $3 AND t.period_start = $4 THEN t.position
				ELSE COALESCE((SELECT max(position) + 1 FROM tickets WHERE user_id = $1 AND period = $3 AND period_start = $4), 0) END,
			period = $3, period_start = $4, updated_at = now()
		WHERE t.user_id = $1 AND t.id = $2
		RETURNING `+cols, userID, id, in.Period, in.start, in.Title, in.Notes, in.Status, in.Priority, in.Tag))
	return t, database.MapErr(err)
}

func (s *Store) Delete(ctx context.Context, userID, id string) error {
	return database.ExecOne(ctx, s.db, `DELETE FROM tickets WHERE user_id = $1 AND id = $2`, userID, id)
}

// CarryOver moves the unfinished tickets of the period before `start` into
// `start` (after the ones already there) and returns how many moved.
func (s *Store) CarryOver(ctx context.Context, userID, period string, start time.Time) (int, error) {
	prev := shift(period, start, -1)
	tag, err := s.db.Exec(ctx, `
		WITH base AS (SELECT COALESCE(max(position) + 1, 0) AS p FROM tickets WHERE user_id = $1 AND period = $2 AND period_start = $3),
		moving AS (
			SELECT id, row_number() OVER (ORDER BY position, created_at) AS n FROM tickets
			WHERE user_id = $1 AND period = $2 AND period_start = $4 AND status <> 'done'
		)
		UPDATE tickets t SET period_start = $3, position = (SELECT p FROM base) + moving.n, updated_at = now()
		FROM moving WHERE t.id = moving.id`, userID, period, start, prev)
	if err != nil {
		return 0, err
	}
	return int(tag.RowsAffected()), nil
}

// MaxImages per ticket.
const MaxImages = 8

// ErrTooManyImages: the ticket already has MaxImages attachments.
var ErrTooManyImages = errors.New("too many images")

// AddImage attaches an image (at the end) to one of the user's tickets.
func (s *Store) AddImage(ctx context.Context, userID, id, imageID string) (Ticket, error) {
	t, err := scan(s.db.QueryRow(ctx, `UPDATE tickets SET image_ids = array_append(image_ids, $3::uuid), updated_at = now()
		WHERE user_id = $1 AND id = $2 AND cardinality(image_ids) < $4 RETURNING `+cols, userID, id, imageID, MaxImages))
	if errors.Is(err, pgx.ErrNoRows) {
		if _, gerr := s.Get(ctx, userID, id); gerr == nil {
			return t, ErrTooManyImages
		}
	}
	return t, database.MapErr(err)
}

// RemoveImage detaches an image from one of the user's tickets.
func (s *Store) RemoveImage(ctx context.Context, userID, id, imageID string) (Ticket, error) {
	t, err := scan(s.db.QueryRow(ctx, `UPDATE tickets SET image_ids = array_remove(image_ids, $3::uuid), updated_at = now()
		WHERE user_id = $1 AND id = $2 RETURNING `+cols, userID, id, imageID))
	return t, database.MapErr(err)
}

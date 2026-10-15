package timetrack

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"businesscenter/internal/platform/database"
)

type Store struct{ db *database.DB }

func NewStore(db *database.DB) *Store { return &Store{db: db} }

type Category struct {
	ID               string `json:"id"`
	Name             string `json:"name"`
	Icon             string `json:"icon"`
	Color            int    `json:"color"`
	DailyGoalMinutes int    `json:"daily_goal_minutes"`
	Position         int    `json:"position"`
	Archived         bool   `json:"archived"`
	Entries          int    `json:"entries"` // how many time entries use it
}

type CategoryInput struct {
	Name             string `json:"name"`
	Icon             string `json:"icon"`
	Color            int    `json:"color"`
	DailyGoalMinutes int    `json:"daily_goal_minutes"`
	Archived         bool   `json:"archived"`
}

type Entry struct {
	ID         string     `json:"id"`
	CategoryID string     `json:"category_id"`
	StartedAt  time.Time  `json:"started_at"`
	EndedAt    *time.Time `json:"ended_at"` // nil = running
	Note       string     `json:"note"`
}

var (
	// ErrArchived: a timer or entry can't use an archived category.
	ErrArchived = errors.New("category is archived")
	// ErrNeedsEnd: only the running timer may be saved without an end.
	ErrNeedsEnd = errors.New("end time required")
)

// starter categories, created once per user
type starter struct {
	en, zh, icon string
	color, goal  int
}

var starters = []starter{
	{"Learning English", "学习英语", "languages", 0, 60},
	{"Learning Mandarin", "学习中文", "book-open", 1, 60},
	{"Learning Data Engineering", "学习数据工程", "database", 2, 90},
	{"Applying for jobs", "投递简历", "send", 3, 120},
	{"Searching job links", "搜索职位链接", "search", 4, 60},
	{"Call review", "通话复盘", "phone", 6, 30},
}

// Seed gives a user the starter categories the first time (names in their
// language); a user who already got them — even if they deleted them all —
// doesn't get them again.
func (s *Store) Seed(ctx context.Context, userID, lang string) error {
	return database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `INSERT INTO time_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, userID)
		if err != nil || tag.RowsAffected() == 0 {
			return err
		}
		for i, c := range starters {
			name := c.en
			if lang == "zh" {
				name = c.zh
			}
			if _, err := tx.Exec(ctx, `INSERT INTO time_categories (user_id, name, icon, color, daily_goal_minutes, position)
				VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`, userID, name, c.icon, c.color, c.goal, i); err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *Store) Categories(ctx context.Context, userID string) ([]Category, error) {
	rows, err := s.db.Query(ctx, `
		SELECT c.id, c.name, c.icon, c.color, c.daily_goal_minutes, c.position, c.archived,
		       (SELECT count(*) FROM time_entries e WHERE e.category_id = c.id)
		FROM time_categories c WHERE c.user_id = $1
		ORDER BY c.archived, c.position, c.created_at`, userID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Category, error) {
		var c Category
		return c, r.Scan(&c.ID, &c.Name, &c.Icon, &c.Color, &c.DailyGoalMinutes, &c.Position, &c.Archived, &c.Entries)
	})
}

func (s *Store) Category(ctx context.Context, userID, id string) (Category, error) {
	var c Category
	err := s.db.QueryRow(ctx, `
		SELECT c.id, c.name, c.icon, c.color, c.daily_goal_minutes, c.position, c.archived,
		       (SELECT count(*) FROM time_entries e WHERE e.category_id = c.id)
		FROM time_categories c WHERE c.user_id = $1 AND c.id = $2`, userID, id).
		Scan(&c.ID, &c.Name, &c.Icon, &c.Color, &c.DailyGoalMinutes, &c.Position, &c.Archived, &c.Entries)
	return c, database.MapErr(err)
}

// CreateCategory adds a category at the end of the list.
func (s *Store) CreateCategory(ctx context.Context, userID string, in CategoryInput) (string, error) {
	var id string
	err := s.db.QueryRow(ctx, `
		INSERT INTO time_categories (user_id, name, icon, color, daily_goal_minutes, archived, position)
		VALUES ($1, $2, $3, $4, $5, $6, COALESCE((SELECT max(position) + 1 FROM time_categories WHERE user_id = $1), 0))
		RETURNING id`, userID, in.Name, in.Icon, in.Color, in.DailyGoalMinutes, in.Archived).Scan(&id)
	return id, database.MapErr(err)
}

func (s *Store) UpdateCategory(ctx context.Context, userID, id string, in CategoryInput) error {
	return database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		if err := database.ExecOne(ctx, tx, `
			UPDATE time_categories SET name = $3, icon = $4, color = $5, daily_goal_minutes = $6, archived = $7
			WHERE user_id = $1 AND id = $2`, userID, id, in.Name, in.Icon, in.Color, in.DailyGoalMinutes, in.Archived); err != nil {
			return err
		}
		if in.Archived {
			// archiving stops its running timer
			_, err := tx.Exec(ctx, `UPDATE time_entries SET ended_at = GREATEST(now(), started_at + interval '1 second')
				WHERE user_id = $1 AND category_id = $2 AND ended_at IS NULL`, userID, id)
			return err
		}
		return nil
	})
}

// ReorderCategories sets the display order to the given ids (other categories keep theirs, after these).
func (s *Store) ReorderCategories(ctx context.Context, userID string, ids []string) error {
	return database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		for i, id := range ids {
			if _, err := tx.Exec(ctx, `UPDATE time_categories SET position = $3 WHERE user_id = $1 AND id = $2`, userID, id, i); err != nil {
				return err
			}
		}
		return nil
	})
}

// DeleteCategory removes a category and all of its time entries.
func (s *Store) DeleteCategory(ctx context.Context, userID, id string) error {
	return database.ExecOne(ctx, s.db, `DELETE FROM time_categories WHERE user_id = $1 AND id = $2`, userID, id)
}

const entryCols = `id, category_id, started_at, ended_at, note`

func scanEntry(r pgx.Row) (Entry, error) {
	var e Entry
	err := r.Scan(&e.ID, &e.CategoryID, &e.StartedAt, &e.EndedAt, &e.Note)
	return e, err
}

// Entries returns the entries that overlap [from, to), the running one included.
func (s *Store) Entries(ctx context.Context, userID string, from, to time.Time) ([]Entry, error) {
	rows, err := s.db.Query(ctx, `SELECT `+entryCols+` FROM time_entries
		WHERE user_id = $1 AND started_at < $3 AND (ended_at IS NULL OR ended_at > $2)
		ORDER BY started_at`, userID, from, to)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Entry, error) { return scanEntry(r) })
}

// Running is the user's running timer, or nil.
func (s *Store) Running(ctx context.Context, userID string) (*Entry, error) {
	e, err := scanEntry(s.db.QueryRow(ctx, `SELECT `+entryCols+` FROM time_entries WHERE user_id = $1 AND ended_at IS NULL`, userID))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &e, nil
}

// usable checks that the category is the user's and not archived.
func usable(ctx context.Context, tx pgx.Tx, userID, categoryID string) error {
	var archived bool
	if err := tx.QueryRow(ctx, `SELECT archived FROM time_categories WHERE user_id = $1 AND id = $2`, userID, categoryID).Scan(&archived); err != nil {
		return database.MapErr(err)
	}
	if archived {
		return ErrArchived
	}
	return nil
}

// stopRunning ends the running timer (if any) at now.
func stopRunning(ctx context.Context, tx pgx.Tx, userID string) (*Entry, error) {
	e, err := scanEntry(tx.QueryRow(ctx, `UPDATE time_entries SET ended_at = GREATEST(now(), started_at + interval '1 second')
		WHERE user_id = $1 AND ended_at IS NULL RETURNING `+entryCols, userID))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &e, nil
}

// Start stops the running timer (switching tasks) and starts a new one.
func (s *Store) Start(ctx context.Context, userID, categoryID, note string) (Entry, error) {
	var out Entry
	err := database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		if err := usable(ctx, tx, userID, categoryID); err != nil {
			return err
		}
		if _, err := stopRunning(ctx, tx, userID); err != nil {
			return err
		}
		e, err := scanEntry(tx.QueryRow(ctx, `INSERT INTO time_entries (user_id, category_id, started_at, note)
			VALUES ($1, $2, now(), $3) RETURNING `+entryCols, userID, categoryID, note))
		out = e
		return database.MapErr(err)
	})
	return out, err
}

// Stop ends the running timer; nil when none was running.
func (s *Store) Stop(ctx context.Context, userID string) (*Entry, error) {
	var out *Entry
	err := database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		e, err := stopRunning(ctx, tx, userID)
		out = e
		return err
	})
	return out, err
}

type EntryInput struct {
	CategoryID string     `json:"category_id"`
	StartedAt  time.Time  `json:"started_at"`
	EndedAt    *time.Time `json:"ended_at"`
	Note       string     `json:"note"`
}

// SaveEntry creates (id "") or updates one of the user's entries. A new entry
// always has an end; an update may leave the running timer running (EndedAt nil).
func (s *Store) SaveEntry(ctx context.Context, userID, id string, in EntryInput) (Entry, error) {
	var out Entry
	err := database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		var e Entry
		var err error
		if id == "" {
			if err := usable(ctx, tx, userID, in.CategoryID); err != nil {
				return err
			}
			e, err = scanEntry(tx.QueryRow(ctx, `INSERT INTO time_entries (user_id, category_id, started_at, ended_at, note)
				VALUES ($1, $2, $3, $4, $5) RETURNING `+entryCols, userID, in.CategoryID, in.StartedAt, in.EndedAt, in.Note))
		} else {
			// an entry may keep an archived category it already had
			var current string
			var running bool
			if err := tx.QueryRow(ctx, `SELECT category_id, ended_at IS NULL FROM time_entries WHERE user_id = $1 AND id = $2`, userID, id).Scan(&current, &running); err != nil {
				return database.MapErr(err)
			}
			if in.EndedAt == nil && !running {
				return ErrNeedsEnd
			}
			if current != in.CategoryID {
				if err := usable(ctx, tx, userID, in.CategoryID); err != nil {
					return err
				}
			}
			e, err = scanEntry(tx.QueryRow(ctx, `UPDATE time_entries SET category_id = $3, started_at = $4, ended_at = $5, note = $6
				WHERE user_id = $1 AND id = $2 RETURNING `+entryCols, userID, id, in.CategoryID, in.StartedAt, in.EndedAt, in.Note))
		}
		out = e
		return database.MapErr(err)
	})
	return out, err
}

func (s *Store) DeleteEntry(ctx context.Context, userID, id string) error {
	return database.ExecOne(ctx, s.db, `DELETE FROM time_entries WHERE user_id = $1 AND id = $2`, userID, id)
}

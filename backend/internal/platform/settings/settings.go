// Package settings stores configuration groups in the database, encrypted,
// so administrators can change them from the UI instead of the .env file.
// Each group is one JSON document under a key such as "calls.google".
package settings

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/security"
)

type Store struct {
	db     *database.DB
	sealer *security.Sealer
}

func New(db *database.DB, sealer *security.Sealer) *Store { return &Store{db: db, sealer: sealer} }

// Meta describes when a group was last saved and by whom (username).
type Meta struct {
	UpdatedAt time.Time `json:"updated_at"`
	UpdatedBy string    `json:"updated_by"`
}

// Load decodes the group into v. found is false when nothing is stored.
func (s *Store) Load(ctx context.Context, key string, v any) (found bool, meta Meta, err error) {
	var sealed []byte
	err = s.db.QueryRow(ctx, `SELECT s.value, s.updated_at, COALESCE(u.username, '')
		FROM app_settings s LEFT JOIN users u ON u.id = s.updated_by WHERE s.key = $1`, key).
		Scan(&sealed, &meta.UpdatedAt, &meta.UpdatedBy)
	if err = database.MapErr(err); errors.Is(err, database.ErrNotFound) {
		return false, meta, nil
	} else if err != nil {
		return false, meta, err
	}
	plain, err := s.sealer.Open(sealed)
	if err != nil {
		return false, meta, errors.New("stored settings can't be decrypted (was the secret key changed?)")
	}
	return true, meta, json.Unmarshal(plain, v)
}

// Save replaces the group. by is the user id making the change.
func (s *Store) Save(ctx context.Context, key string, v any, by *string) error {
	plain, err := json.Marshal(v)
	if err != nil {
		return err
	}
	sealed, err := s.sealer.Seal(plain)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(ctx, `INSERT INTO app_settings (key, value, updated_by) VALUES ($1, $2, $3)
		ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, key, sealed, by)
	return err
}

// Delete removes the group (callers fall back to their defaults).
func (s *Store) Delete(ctx context.Context, key string) error {
	_, err := s.db.Exec(ctx, `DELETE FROM app_settings WHERE key = $1`, key)
	return err
}

// Versions returns when each of the given groups was last saved (missing
// groups are absent). Cheap enough to poll, so several server instances
// notice each other's changes.
func (s *Store) Versions(ctx context.Context, keys ...string) (map[string]time.Time, error) {
	rows, err := s.db.Query(ctx, `SELECT key, updated_at FROM app_settings WHERE key = ANY($1)`, keys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]time.Time{}
	for rows.Next() {
		var k string
		var t time.Time
		if err := rows.Scan(&k, &t); err != nil {
			return nil, err
		}
		out[k] = t
	}
	return out, rows.Err()
}

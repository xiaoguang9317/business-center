// Package images stores small uploaded images (photos, avatars, ticket
// attachments) in the database — the app runs on serverless instances with no
// shared disk — and serves them.
//
// Modules own the references (a photo_id column, a list of ids); they upload
// through their own permission-checked routes with Read + Put, and delete an
// image when it's replaced or its owner is removed. Serving is public by id:
// ids are random UUIDs (unguessable), and an id's content never changes, so
// images cache forever.
package images

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"time"

	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
)

// MaxBytes is the largest image accepted: 3 MB.
const MaxBytes = 3 << 20

// Types accepted (sniffed from the content, not taken from the client).
// SVG is left out on purpose: it can carry scripts.
var allowed = map[string]bool{"image/png": true, "image/jpeg": true, "image/webp": true, "image/gif": true}

var (
	ErrTooLarge = errors.New("the image must be at most 3 MB")
	ErrType     = errors.New("the image must be a PNG, JPEG, WebP or GIF")
	ErrEmpty    = errors.New("no image was sent")
)

type Store struct{ db *database.DB }

func New(db *database.DB) *Store { return &Store{db: db} }

// uploads: at most 60 a minute per user (key), across every module.
var uploads = httpx.NewLimiter(60, time.Minute)

// Read takes the request body as an image (at most MaxBytes) and checks its
// type; key (the user id) is rate-limited. On a problem it writes the error
// response and returns false.
func Read(w http.ResponseWriter, r *http.Request, key string) ([]byte, string, bool) {
	if !uploads.Allow("img:" + key) {
		httpx.Error(w, 429, "too many uploads, try again in a minute")
		return nil, "", false
	}
	data, err := io.ReadAll(io.LimitReader(r.Body, MaxBytes+1))
	if err != nil {
		httpx.Error(w, 400, "couldn't read the image")
		return nil, "", false
	}
	mime, err := check(data)
	if err != nil {
		code := 400
		if errors.Is(err, ErrTooLarge) {
			code = 413
			// read (and drop) the rest, so the browser gets this answer rather than a reset connection
			io.Copy(io.Discard, io.LimitReader(r.Body, 16<<20))
		}
		httpx.Error(w, code, err.Error())
		return nil, "", false
	}
	return data, mime, true
}

func check(data []byte) (string, error) {
	switch {
	case len(data) == 0:
		return "", ErrEmpty
	case len(data) > MaxBytes:
		return "", ErrTooLarge
	}
	mime := http.DetectContentType(data)
	if !allowed[mime] {
		return "", ErrType
	}
	return mime, nil
}

// Put stores an image (already checked by Read) and returns its id.
func (s *Store) Put(ctx context.Context, data []byte, mime string, by *string) (string, error) {
	var id string
	err := s.db.QueryRow(ctx, `INSERT INTO images (mime, data, size, created_by) VALUES ($1, $2, $3, $4) RETURNING id`,
		mime, data, len(data), by).Scan(&id)
	return id, database.MapErr(err)
}

// Delete removes images (ids that are empty or unknown are ignored).
func (s *Store) Delete(ctx context.Context, ids ...string) {
	var keep []string
	for _, id := range ids {
		if httpx.ValidUUID(id) {
			keep = append(keep, id)
		}
	}
	if len(keep) > 0 {
		s.db.Exec(ctx, `DELETE FROM images WHERE id = ANY($1::uuid[])`, keep)
	}
}

// Serve answers GET /api/images/{id}.
func (s *Store) Serve(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		http.NotFound(w, r)
		return
	}
	var mime string
	var data []byte
	if err := s.db.QueryRow(r.Context(), `SELECT mime, data FROM images WHERE id = $1`, id).Scan(&mime, &data); err != nil {
		if errors.Is(database.MapErr(err), database.ErrNotFound) {
			http.NotFound(w, r)
			return
		}
		httpx.Error(w, 500, "internal error")
		return
	}
	h := w.Header()
	h.Set("Content-Type", mime)
	h.Set("Cache-Control", "public, max-age=31536000, immutable")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Security-Policy", "default-src 'none'; sandbox")
	http.ServeContent(w, r, "", zeroTime, bytes.NewReader(data))
}

// zeroTime: no Last-Modified (the content of an id never changes).
var zeroTime = time.Time{}

package identity

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/security"
)

// Sign-in sessions. Every token names a user_sessions row; the guard checks
// it on each request, so signing a session out takes effect immediately.

type Session struct {
	ID           string     `json:"id"`
	UserID       string     `json:"user_id"`
	Username     string     `json:"username"`
	Name         string     `json:"name"`
	CreatedAt    time.Time  `json:"created_at"`
	LastSeenAt   time.Time  `json:"last_seen_at"`
	ExpiresAt    *time.Time `json:"expires_at"` // nil = never (sessions don't expire)
	IP           string     `json:"ip"`
	UserAgent    string     `json:"user_agent"`
	Current      bool       `json:"current"`
	TokenVersion int        `json:"-"`
	RevokedAt    *time.Time `json:"-"`
}

const sessionCols = `s.id, s.user_id, u.username, u.name, s.created_at, s.last_seen_at, s.expires_at, s.ip, s.user_agent, s.token_version, s.revoked_at`

func scanSession(r pgx.Row) (Session, error) {
	var s Session
	err := r.Scan(&s.ID, &s.UserID, &s.Username, &s.Name, &s.CreatedAt, &s.LastSeenAt, &s.ExpiresAt, &s.IP, &s.UserAgent, &s.TokenVersion, &s.RevokedAt)
	return s, database.MapErr(err)
}

// CreateSession starts a session. It doesn't expire: it lasts until it's
// signed out, revoked, the password changes or the user is deactivated.
func (s *Store) CreateSession(ctx context.Context, userID string, tokenVersion int, ip, userAgent string) (string, error) {
	// tidy up long-dead sessions now and then (signed out, or from before sessions stopped expiring)
	s.db.Exec(ctx, `DELETE FROM user_sessions WHERE expires_at < now() - interval '7 days' OR revoked_at < now() - interval '30 days'`)
	var id string
	err := s.db.QueryRow(ctx, `INSERT INTO user_sessions (user_id, token_version, ip, user_agent) VALUES ($1, $2, $3, $4) RETURNING id`,
		userID, tokenVersion, ip, userAgent).Scan(&id)
	return id, database.MapErr(err)
}

func (s *Store) Session(ctx context.Context, id string) (Session, error) {
	return scanSession(s.db.QueryRow(ctx, `SELECT `+sessionCols+` FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1`, id))
}

// TouchSession records activity (callers throttle it).
func (s *Store) TouchSession(ctx context.Context, id string) {
	s.db.Exec(ctx, `UPDATE user_sessions SET last_seen_at = now() WHERE id = $1`, id)
}

// ActiveSessions lists live sessions: not signed out, not expired, made with
// the user's current token version, user still active. userID "" = everyone.
func (s *Store) ActiveSessions(ctx context.Context, userID string) ([]Session, error) {
	rows, err := s.db.Query(ctx, `SELECT `+sessionCols+` FROM user_sessions s JOIN users u ON u.id = s.user_id
		WHERE s.revoked_at IS NULL AND (s.expires_at IS NULL OR s.expires_at > now()) AND s.token_version = u.token_version AND u.active
		  AND ($1 = '' OR s.user_id::text = $1)
		ORDER BY s.last_seen_at DESC`, userID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Session, error) { return scanSession(r) })
}

// RevokeSession signs one session out; userID "" allows any user's session.
func (s *Store) RevokeSession(ctx context.Context, id, userID string) error {
	return database.ExecOne(ctx, s.db, `UPDATE user_sessions SET revoked_at = now()
		WHERE id = $1 AND revoked_at IS NULL AND ($2 = '' OR user_id::text = $2)`, id, userID)
}

// RevokeUserSessions signs out every session of a user except keepID.
func (s *Store) RevokeUserSessions(ctx context.Context, userID, keepID string) (int64, error) {
	tag, err := s.db.Exec(ctx, `UPDATE user_sessions SET revoked_at = now()
		WHERE user_id = $1 AND revoked_at IS NULL AND id::text <> $2`, userID, keepID)
	return tag.RowsAffected(), err
}

// ---- issuing ----

type sessionKey struct{}

// currentSession is the session id of the request (set by Guard).
func currentSession(r *http.Request) string {
	id, _ := r.Context().Value(sessionKey{}).(string)
	return id
}

// issue creates a session for u and returns its token (no expiry).
func (m *Module) issue(r *http.Request, u User) (string, error) {
	ua := r.UserAgent()
	if len(ua) > 400 {
		ua = ua[:400]
	}
	sid, err := m.store.CreateSession(r.Context(), u.ID, u.TokenVersion, httpx.ClientIP(r), ua)
	if err != nil {
		return "", err
	}
	return m.tokens.Issue(u.ID, u.Username, sid, u.TokenVersion)
}

// session issues a token for u and writes the standard login response.
func (m *Module) session(w http.ResponseWriter, r *http.Request, code int, u User) {
	tok, err := m.issue(r, u)
	if err != nil {
		httpx.Error(w, 500, "could not issue token")
		return
	}
	httpx.JSON(w, code, map[string]any{"token": tok, "expires_at": nil, "user": u})
}

// checkSession validates the token's session for the guard and keeps
// last_seen_at roughly current.
func (m *Module) checkSession(ctx context.Context, c *security.Claims) error {
	if c.SessionID == "" || !httpx.ValidUUID(c.SessionID) {
		return errors.New("no session")
	}
	s, err := m.store.Session(ctx, c.SessionID)
	if err != nil {
		return err
	}
	if s.UserID != c.Subject || s.RevokedAt != nil || (s.ExpiresAt != nil && time.Now().After(*s.ExpiresAt)) || s.TokenVersion != c.TokenVersion {
		return errors.New("session ended")
	}
	if time.Since(s.LastSeenAt) > time.Minute {
		m.store.TouchSession(context.WithoutCancel(ctx), s.ID)
	}
	return nil
}

// ---- handlers ----

// logout ends the current session on the server.
func (m *Module) logout(w http.ResponseWriter, r *http.Request) {
	if sid := currentSession(r); sid != "" {
		m.store.RevokeSession(r.Context(), sid, "")
	}
	httpx.NoContent(w)
}

// unlock checks the password to leave the lock screen; the session itself
// is still valid, so no second factor is asked for.
func (m *Module) unlock(w http.ResponseWriter, r *http.Request) {
	if !m.loginLimit.Allow("pw:" + httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many attempts, try again in a minute")
		return
	}
	var in struct {
		Password string `json:"password"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	if !security.CheckPassword(m.me(r).PasswordHash, in.Password) {
		httpx.Error(w, 400, "wrong password")
		return
	}
	httpx.NoContent(w)
}

func (m *Module) sessionsJSON(w http.ResponseWriter, r *http.Request, userID string) {
	ss, err := m.store.ActiveSessions(r.Context(), userID)
	if err != nil {
		httpx.StoreError(w, err, "sessions")
		return
	}
	cur := currentSession(r)
	for i := range ss {
		ss[i].Current = ss[i].ID == cur
	}
	if ss == nil {
		ss = []Session{}
	}
	httpx.JSON(w, 200, ss)
}

func (m *Module) mySessions(w http.ResponseWriter, r *http.Request) {
	m.sessionsJSON(w, r, m.me(r).ID)
}

func (m *Module) revokeMySession(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "session not found")
		return
	}
	if err := m.store.RevokeSession(r.Context(), id, m.me(r).ID); err != nil {
		httpx.StoreError(w, err, "session")
		return
	}
	httpx.NoContent(w)
}

// revokeMyOtherSessions signs out everywhere except this browser.
func (m *Module) revokeMyOtherSessions(w http.ResponseWriter, r *http.Request) {
	n, err := m.store.RevokeUserSessions(r.Context(), m.me(r).ID, currentSession(r))
	if err != nil {
		httpx.StoreError(w, err, "sessions")
		return
	}
	httpx.JSON(w, 200, map[string]int64{"signed_out": n})
}

// ---- administration ----

func (m *Module) allSessions(w http.ResponseWriter, r *http.Request) {
	m.sessionsJSON(w, r, r.URL.Query().Get("user"))
}

func (m *Module) adminRevokeSession(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "session not found")
		return
	}
	s, err := m.store.Session(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "session")
		return
	}
	if err := m.store.RevokeSession(r.Context(), id, ""); err != nil {
		httpx.StoreError(w, err, "session")
		return
	}
	slog.Info("session signed out", "username", s.Username, "ip", s.IP, "by", authz.FromContext(r.Context()).Username)
	httpx.NoContent(w)
}

// adminRevokeUserSessions signs a user out everywhere.
func (m *Module) adminRevokeUserSessions(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "user not found")
		return
	}
	u, err := m.store.UserByID(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	keep := ""
	if id == m.me(r).ID {
		keep = currentSession(r) // don't cut off the admin doing it
	}
	n, err := m.store.RevokeUserSessions(r.Context(), id, keep)
	if err != nil {
		httpx.StoreError(w, err, "sessions")
		return
	}
	slog.Info("user signed out everywhere", "username", u.Username, "sessions", n, "by", m.me(r).Username)
	httpx.JSON(w, 200, map[string]int64{"signed_out": n})
}

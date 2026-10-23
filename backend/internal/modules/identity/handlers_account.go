package identity

import (
	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/images"
	"businesscenter/internal/platform/security"

	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
)

// ---- sign in / register (public) ----

var usernameRe = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]{2,31}$`)

func usernameProblem(u string) string {
	if !usernameRe.MatchString(u) {
		return "username must be 3-32 characters: lowercase letters, digits, '.', '_' or '-'"
	}
	return ""
}

func (m *Module) authConfig(w http.ResponseWriter, _ *http.Request) {
	httpx.JSON(w, 200, map[string]any{"registration": m.allowRegistration})
}

func (m *Module) login(w http.ResponseWriter, r *http.Request) {
	if !m.loginLimit.Allow(httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many login attempts, try again in a minute")
		return
	}
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	u, err := m.store.UserByUsername(r.Context(), strings.TrimSpace(in.Username))
	if errors.Is(err, database.ErrNotFound) {
		security.BurnTime()
		httpx.Error(w, 401, security.ErrBadCredentials.Error())
		return
	}
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	if !security.CheckPassword(u.PasswordHash, in.Password) {
		httpx.Error(w, 401, security.ErrBadCredentials.Error())
		return
	}
	if !u.Active {
		httpx.Error(w, 403, "this account has been disabled — contact an administrator")
		return
	}
	if u.TwoFactor {
		// password OK; the session comes from /login/2fa with a code
		ticket, err := m.tokens.IssueMFATicket(u.ID, u.TokenVersion)
		if err != nil {
			httpx.Error(w, 500, "could not issue token")
			return
		}
		httpx.JSON(w, 200, map[string]any{"two_factor_required": true, "ticket": ticket})
		return
	}
	m.session(w, r, 200, u)
}

// register creates a self-service account with only the built-in "user" role.
func (m *Module) register(w http.ResponseWriter, r *http.Request) {
	if !m.allowRegistration {
		httpx.Error(w, 403, "registration is disabled — ask an administrator for an account")
		return
	}
	if !m.loginLimit.Allow(httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many attempts, try again in a minute")
		return
	}
	var in struct {
		Username string `json:"username"`
		Name     string `json:"name"`
		Password string `json:"password"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	in.Username = strings.ToLower(strings.TrimSpace(in.Username))
	in.Name = strings.TrimSpace(in.Name)
	if p := usernameProblem(in.Username); p != "" {
		httpx.Error(w, 400, p)
		return
	}
	if len(in.Name) > 120 {
		httpx.Error(w, 400, "name must be at most 120 characters")
		return
	}
	if p := security.PasswordProblem(in.Password); p != "" {
		httpx.Error(w, 400, p)
		return
	}
	role, err := m.store.RoleByName(r.Context(), authz.RoleUser)
	if err != nil {
		httpx.StoreError(w, err, "default role")
		return
	}
	hash, err := security.HashPassword(in.Password)
	if err != nil {
		httpx.Error(w, 500, "could not hash password")
		return
	}
	u, err := m.store.CreateUser(r.Context(), in.Username, in.Name, hash, []string{role.ID})
	if errors.Is(err, database.ErrConflict) {
		httpx.Error(w, 409, "that username is taken")
		return
	}
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	slog.Info("user registered", "username", u.Username)
	m.session(w, r, 201, u)
}

// ---- own account (any signed-in user) ----

func (m *Module) getMe(w http.ResponseWriter, r *http.Request) {
	httpx.JSON(w, 200, m.me(r))
}

func (m *Module) updateProfile(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name string `json:"name"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	if len(in.Name) > 120 {
		httpx.Error(w, 400, "name must be at most 120 characters")
		return
	}
	me := m.me(r)
	if err := m.store.UpdateUserName(r.Context(), me.ID, in.Name); err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	u, err := m.store.UserByID(r.Context(), me.ID)
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	httpx.JSON(w, 200, u)
}

// setAvatar uploads the signed-in user's picture (the request body, up to 3 MB).
func (m *Module) setAvatar(w http.ResponseWriter, r *http.Request) {
	me := m.me(r)
	data, mime, ok := images.Read(w, r, me.ID)
	if !ok {
		return
	}
	id, err := m.images.Put(r.Context(), data, mime, &me.ID)
	if err != nil {
		httpx.StoreError(w, err, "image")
		return
	}
	m.saveAvatar(w, r, me.ID, &id)
}

// clearAvatar removes the signed-in user's picture (initials are shown again).
func (m *Module) clearAvatar(w http.ResponseWriter, r *http.Request) {
	m.saveAvatar(w, r, m.me(r).ID, nil)
}

func (m *Module) saveAvatar(w http.ResponseWriter, r *http.Request, userID string, imageID *string) {
	old, err := m.store.SetAvatar(r.Context(), userID, imageID)
	if err != nil {
		if imageID != nil {
			m.images.Delete(r.Context(), *imageID)
		}
		httpx.StoreError(w, err, "user")
		return
	}
	if old != nil {
		m.images.Delete(r.Context(), *old)
	}
	u, err := m.store.UserByID(r.Context(), userID)
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	httpx.JSON(w, 200, u)
}

// changePassword verifies the current password, stores the new one and
// returns a fresh token; all other sessions of this user are signed out.
func (m *Module) changePassword(w http.ResponseWriter, r *http.Request) {
	if !m.loginLimit.Allow("pw:" + httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many attempts, try again in a minute")
		return
	}
	var in struct {
		CurrentPassword string `json:"current_password"`
		NewPassword     string `json:"new_password"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	me := m.me(r)
	if !security.CheckPassword(me.PasswordHash, in.CurrentPassword) {
		httpx.Error(w, 400, "current password is incorrect")
		return
	}
	if p := security.PasswordProblem(in.NewPassword); p != "" {
		httpx.Error(w, 400, p)
		return
	}
	if in.NewPassword == in.CurrentPassword {
		httpx.Error(w, 400, "new password must be different from the current one")
		return
	}
	hash, err := security.HashPassword(in.NewPassword)
	if err != nil {
		httpx.Error(w, 500, "could not hash password")
		return
	}
	if _, err := m.store.SetPassword(r.Context(), me.ID, hash); err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	u, err := m.store.UserByID(r.Context(), me.ID)
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	slog.Info("password changed", "username", u.Username)
	m.session(w, r, 200, u)
}

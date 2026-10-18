// Package identity is the users & access module: sign-in, registration,
// own account, users, roles and the guard that protects every other
// module's routes.
package identity

import (
	"cmp"
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/images"
	"businesscenter/internal/platform/security"
)

const (
	PermUsersManage = "users.manage"
	PermRolesManage = "roles.manage"
)

// Permissions declared by this module.
var Permissions = []authz.Permission{
	{Key: PermUsersManage, Group: "Administration", Label: "Manage users", Description: "Create, disable and delete users, reset passwords, assign roles."},
	{Key: PermRolesManage, Group: "Administration", Label: "Manage roles", Description: "Create, edit and delete roles."},
}

type Options struct {
	// AllowRegistration enables self-service sign-up (new accounts get the "user" role).
	AllowRegistration bool
	// Sealer encrypts two-factor secrets at rest.
	Sealer *security.Sealer
	// Issuer is the name authenticator apps show next to the code.
	Issuer string
}

type Module struct {
	store             *Store
	tokens            *security.TokenManager
	catalog           *authz.Catalog
	allowRegistration bool
	loginLimit        *httpx.Limiter
	sealer            *security.Sealer
	issuer            string
	images            *images.Store
}

func New(db *database.DB, tokens *security.TokenManager, catalog *authz.Catalog, opt Options) *Module {
	return &Module{
		store:             NewStore(db, catalog),
		tokens:            tokens,
		catalog:           catalog,
		allowRegistration: opt.AllowRegistration,
		loginLimit:        httpx.NewLimiter(10, time.Minute),
		sealer:            opt.Sealer,
		issuer:            cmp.Or(opt.Issuer, "Business Center"),
		images:            images.New(db),
	}
}

func (m *Module) Name() string { return "identity" }

func (m *Module) Routes(r *httpx.Router) {
	// public
	r.Public("GET /api/auth/config", m.authConfig)
	r.Public("POST /api/auth/login", m.login)
	r.Public("POST /api/auth/login/2fa", m.loginSecondStep)
	r.Public("POST /api/auth/register", m.register)

	// own account — any signed-in user
	r.Private("GET /api/auth/me", m.getMe)
	r.Private("POST /api/auth/logout", m.logout)
	r.Private("POST /api/auth/unlock", m.unlock)
	r.Private("GET /api/auth/sessions", m.mySessions)
	r.Private("DELETE /api/auth/sessions/{id}", m.revokeMySession)
	r.Private("POST /api/auth/sessions/revoke-others", m.revokeMyOtherSessions)
	r.Private("PATCH /api/auth/profile", m.updateProfile)
	r.Private("PUT /api/auth/avatar", m.setAvatar)
	r.Private("DELETE /api/auth/avatar", m.clearAvatar)
	r.Private("POST /api/auth/password", m.changePassword)
	r.Private("GET /api/auth/2fa", m.twoFactorStatus)
	r.Private("POST /api/auth/2fa/setup", m.twoFactorSetup)
	r.Private("POST /api/auth/2fa/enable", m.twoFactorEnable)
	r.Private("POST /api/auth/2fa/disable", m.twoFactorDisable)
	r.Private("POST /api/auth/2fa/recovery-codes", m.twoFactorRecoveryCodes)
	r.Private("GET /api/permissions", m.listPermissions)

	// administration
	r.Private("GET /api/users", m.listUsers, PermUsersManage)
	r.Private("POST /api/users", m.createUser, PermUsersManage)
	r.Private("PATCH /api/users/{id}", m.updateUser, PermUsersManage)
	r.Private("POST /api/users/{id}/password", m.resetPassword, PermUsersManage)
	r.Private("DELETE /api/users/{id}/2fa", m.resetTwoFactor, PermUsersManage)
	r.Private("DELETE /api/users/{id}/sessions", m.adminRevokeUserSessions, PermUsersManage)
	r.Private("GET /api/sessions", m.allSessions, PermUsersManage)
	r.Private("DELETE /api/sessions/{id}", m.adminRevokeSession, PermUsersManage)
	r.Private("DELETE /api/users/{id}", m.deleteUser, PermUsersManage)
	r.Private("GET /api/roles", m.listRoles, PermRolesManage, PermUsersManage)
	r.Private("POST /api/roles", m.createRole, PermRolesManage)
	r.Private("PATCH /api/roles/{id}", m.updateRole, PermRolesManage)
	r.Private("DELETE /api/roles/{id}", m.deleteRole, PermRolesManage)
}

type userKey struct{}

// Guard is the httpx.Guard every module's private routes go through. The
// user is re-read from the database on every request, so role changes,
// disabling and password changes take effect immediately.
func (m *Module) Guard(h http.HandlerFunc, perms ...string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tok, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || tok == "" {
			httpx.Error(w, 401, "authentication required")
			return
		}
		claims, err := m.tokens.Parse(tok)
		if err != nil {
			httpx.Error(w, 401, "authentication required")
			return
		}
		if err := m.checkSession(r.Context(), claims); err != nil {
			httpx.Error(w, 401, "session expired")
			return
		}
		u, err := m.store.UserByID(r.Context(), claims.Subject)
		if errors.Is(err, database.ErrNotFound) {
			httpx.Error(w, 401, "authentication required")
			return
		}
		if err != nil {
			httpx.StoreError(w, err, "user")
			return
		}
		if !u.Active || u.TokenVersion != claims.TokenVersion {
			httpx.Error(w, 401, "session expired")
			return
		}
		p := u.Principal()
		if len(perms) > 0 && !p.CanAny(perms...) {
			httpx.Error(w, 403, "you don't have permission to do this")
			return
		}
		ctx := authz.WithPrincipal(r.Context(), p)
		ctx = context.WithValue(ctx, userKey{}, &u)
		ctx = context.WithValue(ctx, sessionKey{}, claims.SessionID)
		h(w, r.WithContext(ctx))
	})
}

// me returns the full user record loaded by Guard.
func (m *Module) me(r *http.Request) *User {
	u, _ := r.Context().Value(userKey{}).(*User)
	return u
}

// SeedAdmin creates the first admin account when no user exists yet.
func (m *Module) SeedAdmin(ctx context.Context, username, password string) error {
	n, err := m.store.CountUsers(ctx)
	if err != nil || n > 0 {
		return err
	}
	admin, err := m.store.RoleByName(ctx, authz.RoleAdmin)
	if err != nil {
		return err
	}
	hash, err := security.HashPassword(password)
	if err != nil {
		return err
	}
	if _, err := m.store.CreateUser(ctx, username, "Administrator", hash, []string{admin.ID}); err != nil {
		return err
	}
	slog.Info("no users found — created default admin", "username", username)
	return nil
}

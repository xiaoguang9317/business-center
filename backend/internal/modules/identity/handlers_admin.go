package identity

import (
	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
	"businesscenter/internal/platform/security"

	"errors"
	"log/slog"
	"net/http"
	"slices"
	"strings"
)

// ---- users (users.manage) ----

func (m *Module) listUsers(w http.ResponseWriter, r *http.Request) {
	us, err := m.store.ListUsers(r.Context())
	if err != nil {
		httpx.StoreError(w, err, "users")
		return
	}
	if us == nil {
		us = []User{}
	}
	httpx.JSON(w, 200, us)
}

// validRoleIDs checks that every id is a UUID of an existing role.
func (m *Module) validRoleIDs(w http.ResponseWriter, r *http.Request, ids []string) ([]string, bool) {
	ids = slices.Compact(slices.Sorted(slices.Values(ids)))
	for _, id := range ids {
		if !httpx.ValidUUID(id) {
			httpx.Error(w, 400, "unknown role")
			return nil, false
		}
	}
	n, err := m.store.CountRoles(r.Context(), ids)
	if err != nil {
		httpx.StoreError(w, err, "roles")
		return nil, false
	}
	if n != len(ids) {
		httpx.Error(w, 400, "unknown role")
		return nil, false
	}
	return ids, true
}

func (m *Module) createUser(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string   `json:"username"`
		Name     string   `json:"name"`
		Password string   `json:"password"`
		RoleIDs  []string `json:"role_ids"`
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
	if len(in.RoleIDs) == 0 {
		role, err := m.store.RoleByName(r.Context(), authz.RoleUser)
		if err != nil {
			httpx.StoreError(w, err, "default role")
			return
		}
		in.RoleIDs = []string{role.ID}
	}
	roleIDs, ok := m.validRoleIDs(w, r, in.RoleIDs)
	if !ok {
		return
	}
	hash, err := security.HashPassword(in.Password)
	if err != nil {
		httpx.Error(w, 500, "could not hash password")
		return
	}
	u, err := m.store.CreateUser(r.Context(), in.Username, in.Name, hash, roleIDs)
	if errors.Is(err, database.ErrConflict) {
		httpx.Error(w, 409, "that username is taken")
		return
	}
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	slog.Info("user created", "username", u.Username, "by", m.me(r).Username)
	httpx.JSON(w, 201, u)
}

// updateUser changes any of: name, active, role_ids.
func (m *Module) updateUser(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "user not found")
		return
	}
	var in struct {
		Name    *string   `json:"name"`
		Active  *bool     `json:"active"`
		RoleIDs *[]string `json:"role_ids"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	ctx := r.Context()
	me := m.me(r)

	if in.Name != nil {
		name := strings.TrimSpace(*in.Name)
		if len(name) > 120 {
			httpx.Error(w, 400, "name must be at most 120 characters")
			return
		}
		if err := m.store.UpdateUserName(ctx, id, name); err != nil {
			httpx.StoreError(w, err, "user")
			return
		}
	}
	if in.Active != nil {
		if id == me.ID && !*in.Active {
			httpx.Error(w, 400, "you can't disable your own account")
			return
		}
		if err := m.store.SetUserActive(ctx, id, *in.Active); err != nil {
			userErr(w, err)
			return
		}
	}
	if in.RoleIDs != nil {
		roleIDs, ok := m.validRoleIDs(w, r, *in.RoleIDs)
		if !ok {
			return
		}
		if len(roleIDs) == 0 {
			httpx.Error(w, 400, "a user needs at least one role")
			return
		}
		if err := m.store.SetUserRoles(ctx, id, roleIDs); err != nil {
			userErr(w, err)
			return
		}
	}
	u, err := m.store.UserByID(ctx, id)
	if err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	httpx.JSON(w, 200, u)
}

// resetPassword sets a new password for another user and signs them out.
func (m *Module) resetPassword(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "user not found")
		return
	}
	var in struct {
		Password string `json:"password"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	if p := security.PasswordProblem(in.Password); p != "" {
		httpx.Error(w, 400, p)
		return
	}
	if id == m.me(r).ID {
		httpx.Error(w, 400, "use Account → Change password for your own password")
		return
	}
	hash, err := security.HashPassword(in.Password)
	if err != nil {
		httpx.Error(w, 500, "could not hash password")
		return
	}
	if _, err := m.store.SetPassword(r.Context(), id, hash); err != nil {
		httpx.StoreError(w, err, "user")
		return
	}
	httpx.NoContent(w)
}

func (m *Module) deleteUser(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "user not found")
		return
	}
	if id == m.me(r).ID {
		httpx.Error(w, 400, "you can't delete your own account")
		return
	}
	gone, _ := m.store.UserByID(r.Context(), id)
	if err := m.store.DeleteUser(r.Context(), id); err != nil {
		userErr(w, err)
		return
	}
	if gone.AvatarID != nil {
		m.images.Delete(r.Context(), *gone.AvatarID)
	}
	httpx.NoContent(w)
}

func userErr(w http.ResponseWriter, err error) {
	if errors.Is(err, ErrLastAdmin) {
		httpx.Error(w, 409, "at least one active admin must remain")
		return
	}
	httpx.StoreError(w, err, "user")
}

// ---- roles (roles.manage; listing also for users.manage) ----

func (m *Module) listRoles(w http.ResponseWriter, r *http.Request) {
	rs, err := m.store.ListRoles(r.Context())
	if err != nil {
		httpx.StoreError(w, err, "roles")
		return
	}
	if rs == nil {
		rs = []Role{}
	}
	httpx.JSON(w, 200, rs)
}

func (m *Module) listPermissions(w http.ResponseWriter, _ *http.Request) {
	httpx.JSON(w, 200, m.catalog.List())
}

type roleInput struct {
	Name        string   `json:"name"`
	Description string   `json:"description"`
	Permissions []string `json:"permissions"`
}

// clean validates a role payload and normalises it in place.
func (in *roleInput) clean(catalog *authz.Catalog) string {
	in.Name = strings.TrimSpace(in.Name)
	in.Description = strings.TrimSpace(in.Description)
	if len(in.Name) < 2 || len(in.Name) > 40 {
		return "role name must be 2-40 characters"
	}
	if len(in.Description) > 300 {
		return "description must be at most 300 characters"
	}
	for _, p := range in.Permissions {
		if !catalog.Valid(p) {
			return "unknown permission: " + p
		}
	}
	in.Permissions = slices.Compact(slices.Sorted(slices.Values(in.Permissions)))
	if in.Permissions == nil {
		in.Permissions = []string{}
	}
	return ""
}

func (m *Module) createRole(w http.ResponseWriter, r *http.Request) {
	var in roleInput
	if !httpx.Decode(w, r, &in) {
		return
	}
	if p := in.clean(m.catalog); p != "" {
		httpx.Error(w, 400, p)
		return
	}
	role, err := m.store.CreateRole(r.Context(), in.Name, in.Description, in.Permissions)
	if err != nil {
		httpx.StoreError(w, err, "a role named "+in.Name)
		return
	}
	httpx.JSON(w, 201, role)
}

func (m *Module) updateRole(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "role not found")
		return
	}
	cur, err := m.store.Role(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "role")
		return
	}
	if cur.IsAdmin {
		httpx.Error(w, 400, "the admin role always has every permission and can't be edited")
		return
	}
	var in roleInput
	if !httpx.Decode(w, r, &in) {
		return
	}
	if p := in.clean(m.catalog); p != "" {
		httpx.Error(w, 400, p)
		return
	}
	if cur.IsSystem && !strings.EqualFold(in.Name, cur.Name) {
		httpx.Error(w, 400, "built-in roles can't be renamed")
		return
	}
	role, err := m.store.UpdateRole(r.Context(), id, in.Name, in.Description, in.Permissions)
	if err != nil {
		httpx.StoreError(w, err, "a role named "+in.Name)
		return
	}
	httpx.JSON(w, 200, role)
}

func (m *Module) deleteRole(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "role not found")
		return
	}
	cur, err := m.store.Role(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "role")
		return
	}
	if cur.IsSystem {
		httpx.Error(w, 400, "built-in roles can't be deleted")
		return
	}
	if err := m.store.DeleteRole(r.Context(), id); err != nil {
		httpx.StoreError(w, err, "role")
		return
	}
	httpx.NoContent(w)
}

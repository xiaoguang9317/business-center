package identity

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"

	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
)

// Store is the identity module's data access (users, roles, user_roles).
type Store struct {
	db      *database.DB
	catalog *authz.Catalog
}

func NewStore(db *database.DB, catalog *authz.Catalog) *Store {
	return &Store{db: db, catalog: catalog}
}

var ErrLastAdmin = errors.New("at least one active admin must remain")

type RoleRef struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type User struct {
	ID           string    `json:"id"`
	Username     string    `json:"username"`
	Name         string    `json:"name"`
	Active       bool      `json:"active"`
	Roles        []RoleRef `json:"roles"`
	Permissions  []string  `json:"permissions"`
	IsAdmin      bool      `json:"is_admin"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
	PasswordHash string    `json:"-"`
	TokenVersion int       `json:"-"`
}

// Principal is the user as seen by request handlers.
func (u *User) Principal() *authz.Principal {
	return &authz.Principal{ID: u.ID, Username: u.Username, IsAdmin: u.IsAdmin, Permissions: u.Permissions}
}

// userCols selects a user with its roles and effective permissions.
const userCols = `
	u.id, u.username, u.name, u.active, u.created_at, u.updated_at, u.password_hash, u.token_version,
	COALESCE((SELECT json_agg(json_build_object('id', r.id, 'name', r.name) ORDER BY r.is_system DESC, r.name)
	          FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id), '[]'::json),
	COALESCE((SELECT array_agg(DISTINCT p ORDER BY p)
	          FROM user_roles ur JOIN roles r ON r.id = ur.role_id, unnest(r.permissions) p
	          WHERE ur.user_id = u.id), '{}'),
	EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
	        WHERE ur.user_id = u.id AND r.is_system AND r.name = 'admin')`

func (s *Store) scanUser(row pgx.Row) (User, error) {
	var u User
	err := row.Scan(&u.ID, &u.Username, &u.Name, &u.Active, &u.CreatedAt, &u.UpdatedAt, &u.PasswordHash, &u.TokenVersion,
		&u.Roles, &u.Permissions, &u.IsAdmin)
	if err != nil {
		return u, database.MapErr(err)
	}
	if u.IsAdmin {
		u.Permissions = s.catalog.Keys()
	}
	if u.Permissions == nil {
		u.Permissions = []string{}
	}
	return u, nil
}

func (s *Store) CountUsers(ctx context.Context) (int, error) {
	var n int
	err := s.db.QueryRow(ctx, `SELECT count(*) FROM users`).Scan(&n)
	return n, err
}

// CreateUser inserts a user and assigns the given roles (by id) atomically.
func (s *Store) CreateUser(ctx context.Context, username, name, hash string, roleIDs []string) (User, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return User{}, err
	}
	defer tx.Rollback(ctx)
	var id string
	err = tx.QueryRow(ctx, `INSERT INTO users (username, name, password_hash) VALUES (lower($1), $2, $3) RETURNING id`,
		username, name, hash).Scan(&id)
	if err != nil {
		return User{}, database.MapErr(err)
	}
	if _, err := tx.Exec(ctx, `INSERT INTO user_roles (user_id, role_id) SELECT $1, unnest($2::uuid[])`, id, roleIDs); err != nil {
		return User{}, database.MapErr(err)
	}
	if err := tx.Commit(ctx); err != nil {
		return User{}, err
	}
	return s.UserByID(ctx, id)
}

func (s *Store) UserByUsername(ctx context.Context, username string) (User, error) {
	return s.scanUser(s.db.QueryRow(ctx, `SELECT `+userCols+` FROM users u WHERE u.username = lower($1)`, username))
}

func (s *Store) UserByID(ctx context.Context, id string) (User, error) {
	return s.scanUser(s.db.QueryRow(ctx, `SELECT `+userCols+` FROM users u WHERE u.id = $1`, id))
}

func (s *Store) ListUsers(ctx context.Context) ([]User, error) {
	rows, err := s.db.Query(ctx, `SELECT `+userCols+` FROM users u ORDER BY u.created_at`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (User, error) { return s.scanUser(r) })
}

func (s *Store) UpdateUserName(ctx context.Context, id, name string) error {
	return database.ExecOne(ctx, s.db, `UPDATE users SET name = $2, updated_at = now() WHERE id = $1`, id, name)
}

// SetPassword stores a new hash and bumps token_version, which signs out
// every existing session of that user.
func (s *Store) SetPassword(ctx context.Context, id, hash string) (int, error) {
	var tv int
	err := s.db.QueryRow(ctx, `UPDATE users SET password_hash = $2, token_version = token_version + 1, updated_at = now()
		WHERE id = $1 RETURNING token_version`, id, hash).Scan(&tv)
	return tv, database.MapErr(err)
}

// SetUserActive enables/disables a user. Disabling also ends their sessions
// and is refused if they are the last active admin.
func (s *Store) SetUserActive(ctx context.Context, id string, active bool) error {
	return database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		if err := database.ExecOne(ctx, tx, `UPDATE users SET active = $2, updated_at = now(),
			token_version = token_version + CASE WHEN $2 THEN 0 ELSE 1 END WHERE id = $1`, id, active); err != nil {
			return err
		}
		return ensureAdminRemains(ctx, tx)
	})
}

// SetUserRoles replaces a user's roles. Refused if no active admin would remain.
func (s *Store) SetUserRoles(ctx context.Context, id string, roleIDs []string) error {
	return database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		var exists bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM users WHERE id = $1)`, id).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			return database.ErrNotFound
		}
		if _, err := tx.Exec(ctx, `DELETE FROM user_roles WHERE user_id = $1`, id); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO user_roles (user_id, role_id) SELECT $1, unnest($2::uuid[])`, id, roleIDs); err != nil {
			return database.MapErr(err)
		}
		if _, err := tx.Exec(ctx, `UPDATE users SET updated_at = now() WHERE id = $1`, id); err != nil {
			return err
		}
		return ensureAdminRemains(ctx, tx)
	})
}

// DeleteUser removes a user. Refused if they are the last active admin.
func (s *Store) DeleteUser(ctx context.Context, id string) error {
	return database.InTx(ctx, s.db, func(tx pgx.Tx) error {
		if err := database.ExecOne(ctx, tx, `DELETE FROM users WHERE id = $1`, id); err != nil {
			return err
		}
		return ensureAdminRemains(ctx, tx)
	})
}

// ensureAdminRemains fails the surrounding transaction when it would leave
// the system without an active admin.
func ensureAdminRemains(ctx context.Context, tx pgx.Tx) error {
	var n int
	err := tx.QueryRow(ctx, `SELECT count(*) FROM users u
		JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id
		WHERE u.active AND r.is_system AND r.name = 'admin'`).Scan(&n)
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrLastAdmin
	}
	return nil
}

// ---- roles ----

type Role struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	Permissions []string  `json:"permissions"`
	IsSystem    bool      `json:"is_system"`
	IsAdmin     bool      `json:"is_admin"`
	UserCount   int       `json:"user_count"`
	CreatedAt   time.Time `json:"created_at"`
}

const roleCols = `r.id, r.name, r.description, r.permissions, r.is_system, r.is_system AND r.name = 'admin', r.created_at,
	(SELECT count(*) FROM user_roles ur WHERE ur.role_id = r.id)`

func (s *Store) scanRole(row pgx.Row) (Role, error) {
	var r Role
	err := row.Scan(&r.ID, &r.Name, &r.Description, &r.Permissions, &r.IsSystem, &r.IsAdmin, &r.CreatedAt, &r.UserCount)
	if err != nil {
		return r, database.MapErr(err)
	}
	if r.IsAdmin {
		r.Permissions = s.catalog.Keys()
	}
	if r.Permissions == nil {
		r.Permissions = []string{}
	}
	return r, nil
}

func (s *Store) ListRoles(ctx context.Context) ([]Role, error) {
	rows, err := s.db.Query(ctx, `SELECT `+roleCols+` FROM roles r ORDER BY r.is_system DESC, lower(r.name)`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Role, error) { return s.scanRole(r) })
}

func (s *Store) Role(ctx context.Context, id string) (Role, error) {
	return s.scanRole(s.db.QueryRow(ctx, `SELECT `+roleCols+` FROM roles r WHERE r.id = $1`, id))
}

func (s *Store) RoleByName(ctx context.Context, name string) (Role, error) {
	return s.scanRole(s.db.QueryRow(ctx, `SELECT `+roleCols+` FROM roles r WHERE lower(r.name) = lower($1)`, name))
}

// CountRoles returns how many of the given role ids exist.
func (s *Store) CountRoles(ctx context.Context, ids []string) (int, error) {
	var n int
	err := s.db.QueryRow(ctx, `SELECT count(*) FROM roles WHERE id = ANY($1::uuid[])`, ids).Scan(&n)
	return n, err
}

func (s *Store) CreateRole(ctx context.Context, name, description string, perms []string) (Role, error) {
	var id string
	err := s.db.QueryRow(ctx, `INSERT INTO roles (name, description, permissions) VALUES ($1, $2, $3) RETURNING id`,
		name, description, perms).Scan(&id)
	if err != nil {
		return Role{}, database.MapErr(err)
	}
	return s.Role(ctx, id)
}

func (s *Store) UpdateRole(ctx context.Context, id, name, description string, perms []string) (Role, error) {
	if err := database.ExecOne(ctx, s.db, `UPDATE roles SET name = $2, description = $3, permissions = $4 WHERE id = $1`,
		id, name, description, perms); err != nil {
		return Role{}, err
	}
	return s.Role(ctx, id)
}

func (s *Store) DeleteRole(ctx context.Context, id string) error {
	return database.ExecOne(ctx, s.db, `DELETE FROM roles WHERE id = $1 AND NOT is_system`, id)
}

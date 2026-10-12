// Package authz holds the authorization primitives shared by all modules:
// the permission catalog and the signed-in principal.
//
// Permissions are declared in code by each module (they guard that module's
// routes). Roles are data managed by admins and grant permissions. The
// built-in "admin" role implicitly holds every permission, including ones
// added by future modules.
package authz

import (
	"context"
	"slices"
)

// Built-in role names. Both always exist and cannot be deleted.
const (
	RoleAdmin = "admin"
	RoleUser  = "user"
)

// DashboardView is the app-level permission for the home overview.
const DashboardView = "dashboard.view"

// CorePermissions are app-level (not owned by a module).
var CorePermissions = []Permission{
	{Key: DashboardView, Group: "General", Label: "View dashboard", Description: "See the business overview and module statistics on the home page."},
}

// Permission is one grantable capability, e.g. "licenses.create".
type Permission struct {
	Key         string `json:"key"`
	Group       string `json:"group"` // UI section, usually the module name
	Label       string `json:"label"`
	Description string `json:"description"`
}

// Catalog is the ordered set of every permission the app's modules declare.
type Catalog struct {
	list  []Permission
	index map[string]bool
}

// NewCatalog combines module permission lists, in the order given.
// Duplicate keys panic: they are a programming error.
func NewCatalog(lists ...[]Permission) *Catalog {
	c := &Catalog{index: map[string]bool{}}
	for _, l := range lists {
		for _, p := range l {
			if c.index[p.Key] {
				panic("authz: duplicate permission " + p.Key)
			}
			c.index[p.Key] = true
			c.list = append(c.list, p)
		}
	}
	return c
}

func (c *Catalog) List() []Permission    { return c.list }
func (c *Catalog) Valid(key string) bool { return c.index[key] }

// Keys returns every permission key.
func (c *Catalog) Keys() []string {
	out := make([]string, len(c.list))
	for i, p := range c.list {
		out[i] = p.Key
	}
	return out
}

// Principal is the signed-in user as seen by request handlers.
type Principal struct {
	ID          string
	Username    string
	IsAdmin     bool
	Permissions []string
}

// Can reports whether the principal holds perm (admins hold all).
func (p *Principal) Can(perm string) bool {
	return p.IsAdmin || slices.Contains(p.Permissions, perm)
}

// CanAny reports whether the principal holds at least one of perms.
func (p *Principal) CanAny(perms ...string) bool {
	return slices.ContainsFunc(perms, p.Can)
}

type ctxKey struct{}

// WithPrincipal stores p in the context (done by the identity guard).
func WithPrincipal(ctx context.Context, p *Principal) context.Context {
	return context.WithValue(ctx, ctxKey{}, p)
}

// FromContext returns the signed-in principal, or nil on public routes.
func FromContext(ctx context.Context) *Principal {
	p, _ := ctx.Value(ctxKey{}).(*Principal)
	return p
}

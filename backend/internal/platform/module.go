// Package platform defines the contract between the app and its modules.
// Subpackages hold the shared infrastructure (config, database, httpx,
// security, authz); none of them may import a module.
package platform

import "businesscenter/internal/platform/httpx"

// Module is a self-contained business area (identity, licensing, crm, …).
// It owns its tables, store, handlers and permissions, and exposes a
// package-level `Permissions []authz.Permission` for the catalog.
type Module interface {
	// Name is a short identifier, e.g. "licensing".
	Name() string
	// Routes registers the module's HTTP endpoints.
	Routes(r *httpx.Router)
}

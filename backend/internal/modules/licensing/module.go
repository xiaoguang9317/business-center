// Package licensing is the license-key module: products, Ed25519-signed
// licenses, verification and the signing key. The crypto lives in ./keys.
package licensing

import (
	"context"
	"time"

	"businesscenter/internal/modules/licensing/keys"
	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
)

const (
	PermLicensesView   = "licenses.view"
	PermLicensesCreate = "licenses.create"
	PermLicensesRevoke = "licenses.revoke"
	PermProductsView   = "products.view"
	PermProductsManage = "products.manage"
	PermVerifyUse      = "verify.use"
	PermKeysView       = "keys.view"
)

// Permissions declared by this module.
var Permissions = []authz.Permission{
	{Key: PermVerifyUse, Group: "Licensing", Label: "Verify licenses", Description: "Check payload + key pairs and activation tokens."},
	{Key: PermLicensesView, Group: "Licensing", Label: "View licenses", Description: "Browse and search licenses, see their details and statistics."},
	{Key: PermLicensesCreate, Group: "Licensing", Label: "Generate licenses", Description: "Sign and issue new license keys."},
	{Key: PermLicensesRevoke, Group: "Licensing", Label: "Revoke licenses", Description: "Revoke and restore issued licenses."},
	{Key: PermProductsView, Group: "Licensing", Label: "View products", Description: "See the product list."},
	{Key: PermProductsManage, Group: "Licensing", Label: "Manage products", Description: "Create and delete products."},
	{Key: PermKeysView, Group: "Licensing", Label: "View signing key", Description: "See the Ed25519 public key and integration details."},
}

type Module struct {
	store       *Store
	signer      *keys.Signer
	verifyLimit *httpx.Limiter
}

// New creates the module and registers the signer's public key so licenses
// it signs can be verified (also after a future key rotation).
func New(ctx context.Context, db *database.DB, signer *keys.Signer) (*Module, error) {
	m := &Module{store: NewStore(db), signer: signer, verifyLimit: httpx.NewLimiter(120, time.Minute)}
	if err := m.store.RegisterSigningKey(ctx, signer.KeyID, signer.Pub); err != nil {
		return nil, err
	}
	return m, nil
}

func (m *Module) Name() string { return "licensing" }

func (m *Module) Routes(r *httpx.Router) {
	// public — called by client applications
	r.Public("POST /api/verify", m.verify)
	r.Public("POST /api/verify/token", m.verifyToken)
	r.Public("GET /api/public-key", m.publicKey)

	r.Private("GET /api/licensing/stats", m.stats, authz.DashboardView, PermLicensesView)
	r.Private("GET /api/products", m.listProducts, PermProductsView, PermLicensesView, PermLicensesCreate, PermVerifyUse)
	r.Private("POST /api/products", m.createProduct, PermProductsManage)
	r.Private("DELETE /api/products/{id}", m.deleteProduct, PermProductsManage)
	r.Private("GET /api/licenses", m.listLicenses, PermLicensesView)
	r.Private("POST /api/licenses", m.createLicense, PermLicensesCreate)
	r.Private("GET /api/licenses/{id}", m.getLicense, PermLicensesView, PermLicensesCreate)
	r.Private("POST /api/licenses/{id}/revoke", m.revokeLicense, PermLicensesRevoke)
	r.Private("POST /api/licenses/{id}/restore", m.restoreLicense, PermLicensesRevoke)
	r.Private("GET /api/payload/random", m.randomPayload, PermLicensesCreate)
}

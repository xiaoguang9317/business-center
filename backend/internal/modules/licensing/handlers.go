package licensing

import (
	"crypto/ed25519"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"businesscenter/internal/modules/licensing/keys"
	"businesscenter/internal/platform/authz"
	"businesscenter/internal/platform/database"
	"businesscenter/internal/platform/httpx"
)

// ---- dashboard ----

func (m *Module) stats(w http.ResponseWriter, r *http.Request) {
	st, err := m.store.Stats(r.Context())
	if err != nil {
		httpx.StoreError(w, err, "stats")
		return
	}
	for i := range st.Recent {
		st.Recent[i].LicenseKey = keys.Format(st.Recent[i].LicenseKey)
		st.Recent[i].Payload = keys.Format(st.Recent[i].Payload)
	}
	httpx.JSON(w, 200, st)
}

// ---- products ----

var productCode = regexp.MustCompile(`^[A-Z0-9][A-Z0-9_-]{1,31}$`)

func (m *Module) listProducts(w http.ResponseWriter, r *http.Request) {
	ps, err := m.store.ListProducts(r.Context())
	if err != nil {
		httpx.StoreError(w, err, "products")
		return
	}
	if ps == nil {
		ps = []Product{}
	}
	httpx.JSON(w, 200, ps)
}

func (m *Module) createProduct(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name        string `json:"name"`
		Code        string `json:"code"`
		Description string `json:"description"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	in.Code = strings.ToUpper(strings.TrimSpace(in.Code))
	if in.Name == "" || len(in.Name) > 120 {
		httpx.Error(w, 400, "name is required (max 120 characters)")
		return
	}
	if !productCode.MatchString(in.Code) {
		httpx.Error(w, 400, "code must be 2-32 characters: A-Z, 0-9, '-' or '_'")
		return
	}
	p, err := m.store.CreateProduct(r.Context(), in.Name, in.Code, strings.TrimSpace(in.Description))
	if err != nil {
		httpx.StoreError(w, err, "a product with code "+in.Code)
		return
	}
	httpx.JSON(w, 201, p)
}

func (m *Module) deleteProduct(w http.ResponseWriter, r *http.Request) {
	err := m.store.DeleteProduct(r.Context(), r.PathValue("id"))
	if errors.Is(err, database.ErrInUse) {
		httpx.Error(w, 409, "this product has licenses; revoke them instead of deleting the product")
		return
	}
	if err != nil {
		httpx.StoreError(w, err, "product")
		return
	}
	httpx.NoContent(w)
}

// ---- licenses ----

// licenseView is the API shape of a license: codes formatted, crypto material
// exposed as encoded strings.
type licenseView struct {
	License
	Signature string `json:"signature"`
	Claims    string `json:"claims"`
	Token     string `json:"activation_token"`
}

func view(l License) licenseView {
	v := licenseView{
		License:   l,
		Signature: hex.EncodeToString(l.Signature),
		Claims:    string(l.SignedMessage),
		Token:     keys.Token(l.SignedMessage, l.Signature),
	}
	v.Payload = keys.Format(l.Payload)
	v.LicenseKey = keys.Format(l.LicenseKey)
	return v
}

func (m *Module) listLicenses(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	offset, _ := strconv.Atoi(q.Get("offset"))
	if offset < 0 {
		offset = 0
	}
	state := q.Get("state")
	if state != "" && state != "active" && state != "revoked" && state != "expired" {
		httpx.Error(w, 400, "state must be active, revoked or expired")
		return
	}
	product := q.Get("product")
	if product != "" && !httpx.ValidUUID(product) {
		httpx.Error(w, 400, "product must be a UUID")
		return
	}
	ls, total, err := m.store.ListLicenses(r.Context(), LicenseFilter{
		Query: q.Get("q"), State: state, ProductID: product, Limit: limit, Offset: offset,
	})
	if err != nil {
		httpx.StoreError(w, err, "licenses")
		return
	}
	items := make([]licenseView, len(ls))
	for i, l := range ls {
		items[i] = view(l)
	}
	httpx.JSON(w, 200, map[string]any{"items": items, "total": total, "limit": limit, "offset": offset})
}

func (m *Module) createLicense(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ProductID     string   `json:"product_id"`
		Payload       string   `json:"payload"`
		CustomerName  string   `json:"customer_name"`
		CustomerEmail string   `json:"customer_email"`
		Features      []string `json:"features"`
		Notes         string   `json:"notes"`
		ExpiresAt     string   `json:"expires_at"` // RFC 3339 or YYYY-MM-DD; empty = perpetual
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	ctx := r.Context()

	if !httpx.ValidUUID(in.ProductID) {
		httpx.Error(w, 400, "choose a product")
		return
	}
	product, err := m.store.Product(ctx, in.ProductID)
	if err != nil {
		httpx.StoreError(w, err, "product")
		return
	}

	var payload string
	if strings.TrimSpace(in.Payload) == "" {
		payload, err = keys.RandomCode()
		if err != nil {
			httpx.Error(w, 500, "could not generate payload")
			return
		}
	} else if payload, err = keys.Normalize(in.Payload); err != nil {
		httpx.Error(w, 400, "payload: "+err.Error())
		return
	}

	now := time.Now().UTC().Truncate(time.Second)
	var expires *time.Time
	if e := strings.TrimSpace(in.ExpiresAt); e != "" {
		t, err := time.Parse(time.RFC3339, e)
		if err != nil {
			t, err = time.Parse("2006-01-02", e)
			t = t.Add(24*time.Hour - time.Second) // end of that day, UTC
		}
		if err != nil {
			httpx.Error(w, 400, "expires_at must be a date (YYYY-MM-DD) or RFC 3339 timestamp")
			return
		}
		t = t.UTC().Truncate(time.Second)
		if !t.After(now) {
			httpx.Error(w, 400, "expiry must be in the future")
			return
		}
		expires = &t
	}

	features := cleanFeatures(in.Features)
	if len(features) > 32 {
		httpx.Error(w, 400, "at most 32 features")
		return
	}

	id, err := newUUID()
	if err != nil {
		httpx.Error(w, 500, "could not generate id")
		return
	}
	claims := keys.Claims{
		Version: 1, LicenseID: id, Product: product.Code, Payload: payload,
		Customer: strings.TrimSpace(in.CustomerName), Features: features, IssuedAt: now.Unix(),
	}
	if expires != nil {
		claims.ExpiresAt = expires.Unix()
	}
	msg, sig, key, err := m.signer.Sign(claims)
	if err != nil {
		httpx.Error(w, 500, "signing failed")
		return
	}

	userID := authz.FromContext(ctx).ID
	l := License{
		ID: id, ProductID: product.ID, Payload: payload, LicenseKey: key,
		CustomerName: claims.Customer, CustomerEmail: strings.TrimSpace(in.CustomerEmail),
		Features: features, Notes: strings.TrimSpace(in.Notes),
		IssuedAt: now, ExpiresAt: expires, KeyID: m.signer.KeyID,
		SignedMessage: msg, Signature: sig, CreatedBy: &userID,
	}
	if err := m.store.CreateLicense(ctx, l); err != nil {
		httpx.StoreError(w, err, "license")
		return
	}
	created, err := m.store.License(ctx, id)
	if err != nil {
		httpx.StoreError(w, err, "license")
		return
	}
	slog.Info("license issued", "id", id, "product", product.Code, "by", userID)
	httpx.JSON(w, 201, view(created))
}

func (m *Module) getLicense(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "license not found")
		return
	}
	l, err := m.store.License(r.Context(), id)
	if err != nil {
		httpx.StoreError(w, err, "license")
		return
	}
	httpx.JSON(w, 200, view(l))
}

func (m *Module) revokeLicense(w http.ResponseWriter, r *http.Request)  { m.setStatus(w, r, "revoked") }
func (m *Module) restoreLicense(w http.ResponseWriter, r *http.Request) { m.setStatus(w, r, "active") }

func (m *Module) setStatus(w http.ResponseWriter, r *http.Request, status string) {
	id := r.PathValue("id")
	if !httpx.ValidUUID(id) {
		httpx.Error(w, 404, "license not found")
		return
	}
	if err := m.store.SetLicenseStatus(r.Context(), id, status); err != nil {
		httpx.StoreError(w, err, "license")
		return
	}
	m.getLicense(w, r)
}

func (m *Module) randomPayload(w http.ResponseWriter, _ *http.Request) {
	c, err := keys.RandomCode()
	if err != nil {
		httpx.Error(w, 500, "could not generate payload")
		return
	}
	httpx.JSON(w, 200, map[string]string{"payload": keys.Format(c)})
}

// ---- public: verification ----

type verifyResult struct {
	Valid     bool       `json:"valid"`
	Reason    string     `json:"reason"`
	Message   string     `json:"message"`
	Product   string     `json:"product,omitempty"`
	Customer  string     `json:"customer,omitempty"`
	Features  []string   `json:"features,omitempty"`
	IssuedAt  *time.Time `json:"issued_at,omitempty"`
	ExpiresAt *time.Time `json:"expires_at,omitempty"`
	KeyID     string     `json:"kid,omitempty"`
}

var reasons = map[string]string{
	"valid":            "License is genuine and active.",
	"malformed":        "Payload and license key must both look like XXXX-XXXX-XXXX-XXXX.",
	"unknown_key":      "No license with this key exists.",
	"payload_mismatch": "This license key was not issued for this payload.",
	"product_mismatch": "This license belongs to a different product.",
	"bad_signature":    "The Ed25519 signature does not match — the license was tampered with.",
	"unknown_signer":   "The license was signed by a key this server does not know.",
	"revoked":          "The signature is genuine, but the license has been revoked.",
	"expired":          "The signature is genuine, but the license has expired.",
}

func result(reason string) verifyResult {
	return verifyResult{Valid: reason == "valid", Reason: reason, Message: reasons[reason]}
}

// check runs the full verification of a stored license against the
// signature and its lifecycle state.
func (m *Module) check(r *http.Request, l License, productCode string) verifyResult {
	pub, err := m.store.SigningKey(r.Context(), l.KeyID)
	if err != nil {
		return result("unknown_signer")
	}
	if !keys.Verify(ed25519.PublicKey(pub), l.SignedMessage, l.Signature, l.LicenseKey) {
		return result("bad_signature")
	}
	reason := "valid"
	switch {
	case productCode != "" && !strings.EqualFold(productCode, l.ProductCode):
		reason = "product_mismatch"
	case l.State == "revoked":
		reason = "revoked"
	case l.State == "expired":
		reason = "expired"
	}
	res := result(reason)
	res.Product, res.Customer, res.Features, res.KeyID = l.ProductName, l.CustomerName, l.Features, l.KeyID
	issued := l.IssuedAt
	res.IssuedAt, res.ExpiresAt = &issued, l.ExpiresAt
	return res
}

func (m *Module) verify(w http.ResponseWriter, r *http.Request) {
	if !m.verifyLimit.Allow(httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many verification requests")
		return
	}
	var in struct {
		Payload    string `json:"payload"`
		LicenseKey string `json:"license_key"`
		Product    string `json:"product"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	payload, err1 := keys.Normalize(in.Payload)
	key, err2 := keys.Normalize(in.LicenseKey)
	if err1 != nil || err2 != nil {
		httpx.JSON(w, 200, result("malformed"))
		return
	}

	var res verifyResult
	var lid *string
	l, err := m.store.LicenseByKey(r.Context(), key)
	switch {
	case errors.Is(err, database.ErrNotFound):
		res = result("unknown_key")
	case err != nil:
		httpx.StoreError(w, err, "license")
		return
	case l.Payload != payload:
		lid = &l.ID
		res = result("payload_mismatch")
	default:
		lid = &l.ID
		res = m.check(r, l, in.Product)
	}
	if err := m.store.RecordVerification(r.Context(), lid, key, payload, res.Reason, httpx.ClientIP(r)); err != nil {
		slog.Warn("record verification", "err", err)
	}
	httpx.JSON(w, 200, res)
}

// verifyToken checks an activation token: the signature is verified purely
// from the token (as an offline client would), then the server adds the
// live revocation/expiry state.
func (m *Module) verifyToken(w http.ResponseWriter, r *http.Request) {
	if !m.verifyLimit.Allow(httpx.ClientIP(r)) {
		httpx.Error(w, 429, "too many verification requests")
		return
	}
	var in struct {
		Token string `json:"token"`
	}
	if !httpx.Decode(w, r, &in) {
		return
	}
	msg, sig, c, err := keys.ParseToken(in.Token)
	if err != nil {
		res := result("malformed")
		res.Message = err.Error()
		httpx.JSON(w, 200, res)
		return
	}
	pub, err := m.store.SigningKey(r.Context(), c.KeyID)
	if err != nil {
		httpx.JSON(w, 200, result("unknown_signer"))
		return
	}
	key := keys.DeriveKey(sig)
	if !keys.Verify(ed25519.PublicKey(pub), msg, sig, key) {
		httpx.JSON(w, 200, result("bad_signature"))
		return
	}
	l, err := m.store.LicenseByKey(r.Context(), key)
	if err != nil {
		httpx.JSON(w, 200, result("unknown_key"))
		return
	}
	res := m.check(r, l, "")
	if err := m.store.RecordVerification(r.Context(), &l.ID, key, l.Payload, res.Reason, httpx.ClientIP(r)); err != nil {
		slog.Warn("record verification", "err", err)
	}
	httpx.JSON(w, 200, struct {
		verifyResult
		Payload    string `json:"payload"`
		LicenseKey string `json:"license_key"`
	}{res, keys.Format(l.Payload), keys.Format(l.LicenseKey)})
}

func (m *Module) publicKey(w http.ResponseWriter, _ *http.Request) {
	der, _ := marshalPKIX(m.signer.Pub)
	httpx.JSON(w, 200, map[string]string{
		"algorithm":  "Ed25519",
		"kid":        m.signer.KeyID,
		"public_key": base64.StdEncoding.EncodeToString(m.signer.Pub),
		"hex":        hex.EncodeToString(m.signer.Pub),
		"pem":        pemEncode(der),
	})
}

// ---- small utilities ----

func cleanFeatures(in []string) []string {
	seen := map[string]bool{}
	out := []string{}
	for _, f := range in {
		f = strings.ToLower(strings.TrimSpace(f))
		if f == "" || len(f) > 64 || seen[f] {
			continue
		}
		seen[f] = true
		out = append(out, f)
	}
	return out
}

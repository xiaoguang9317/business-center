package licensing

import (
	"context"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"businesscenter/internal/platform/database"
)

// Store is the licensing module's data access (products, licenses,
// verifications, signing keys).
type Store struct{ db *database.DB }

func NewStore(db *database.DB) *Store { return &Store{db: db} }

// ---- signing keys ----

func (s *Store) RegisterSigningKey(ctx context.Context, kid string, pub []byte) error {
	_, err := s.db.Exec(ctx, `INSERT INTO signing_keys (kid, public_key) VALUES ($1, $2) ON CONFLICT (kid) DO NOTHING`, kid, pub)
	return err
}

func (s *Store) SigningKey(ctx context.Context, kid string) ([]byte, error) {
	var pub []byte
	err := s.db.QueryRow(ctx, `SELECT public_key FROM signing_keys WHERE kid = $1`, kid).Scan(&pub)
	return pub, database.MapErr(err)
}

// ---- products ----

type Product struct {
	ID           string    `json:"id"`
	Name         string    `json:"name"`
	Code         string    `json:"code"`
	Description  string    `json:"description"`
	CreatedAt    time.Time `json:"created_at"`
	LicenseCount int       `json:"license_count"`
	ActiveCount  int       `json:"active_count"`
}

func (s *Store) ListProducts(ctx context.Context) ([]Product, error) {
	rows, err := s.db.Query(ctx, `
		SELECT p.id, p.name, p.code, p.description, p.created_at,
		       count(l.id),
		       count(l.id) FILTER (WHERE l.status = 'active' AND (l.expires_at IS NULL OR l.expires_at > now()))
		FROM products p LEFT JOIN licenses l ON l.product_id = p.id
		GROUP BY p.id ORDER BY p.name`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(r pgx.CollectableRow) (Product, error) {
		var p Product
		err := r.Scan(&p.ID, &p.Name, &p.Code, &p.Description, &p.CreatedAt, &p.LicenseCount, &p.ActiveCount)
		return p, err
	})
}

func (s *Store) CreateProduct(ctx context.Context, name, code, desc string) (Product, error) {
	var p Product
	err := s.db.QueryRow(ctx, `INSERT INTO products (name, code, description) VALUES ($1, $2, $3)
		RETURNING id, name, code, description, created_at`, name, code, desc).
		Scan(&p.ID, &p.Name, &p.Code, &p.Description, &p.CreatedAt)
	return p, database.MapErr(err)
}

func (s *Store) Product(ctx context.Context, id string) (Product, error) {
	var p Product
	err := s.db.QueryRow(ctx, `SELECT id, name, code, description, created_at FROM products WHERE id = $1`, id).
		Scan(&p.ID, &p.Name, &p.Code, &p.Description, &p.CreatedAt)
	return p, database.MapErr(err)
}

func (s *Store) DeleteProduct(ctx context.Context, id string) error {
	tag, err := s.db.Exec(ctx, `DELETE FROM products WHERE id = $1`, id)
	if err != nil {
		return database.MapErr(err)
	}
	if tag.RowsAffected() == 0 {
		return database.ErrNotFound
	}
	return nil
}

// ---- licenses ----

type License struct {
	ID            string     `json:"id"`
	ProductID     string     `json:"product_id"`
	ProductName   string     `json:"product_name"`
	ProductCode   string     `json:"product_code"`
	Payload       string     `json:"payload"`
	LicenseKey    string     `json:"license_key"`
	CustomerName  string     `json:"customer_name"`
	CustomerEmail string     `json:"customer_email"`
	Features      []string   `json:"features"`
	Notes         string     `json:"notes"`
	Status        string     `json:"status"` // stored: active | revoked
	State         string     `json:"state"`  // effective: active | revoked | expired
	IssuedAt      time.Time  `json:"issued_at"`
	ExpiresAt     *time.Time `json:"expires_at"`
	RevokedAt     *time.Time `json:"revoked_at"`
	KeyID         string     `json:"kid"`
	SignedMessage []byte     `json:"-"`
	Signature     []byte     `json:"-"`
	CreatedBy     *string    `json:"created_by"`
	CreatedAt     time.Time  `json:"created_at"`
}

const licenseCols = `
	l.id, l.product_id, p.name, p.code, l.payload, l.license_key, l.customer_name, l.customer_email,
	l.features, l.notes, l.status,
	CASE WHEN l.status = 'revoked' THEN 'revoked'
	     WHEN l.expires_at IS NOT NULL AND l.expires_at <= now() THEN 'expired'
	     ELSE 'active' END,
	l.issued_at, l.expires_at, l.revoked_at, l.kid, l.signed_message, l.signature, l.created_by, l.created_at`

func scanLicense(r pgx.Row) (License, error) {
	var l License
	err := r.Scan(&l.ID, &l.ProductID, &l.ProductName, &l.ProductCode, &l.Payload, &l.LicenseKey,
		&l.CustomerName, &l.CustomerEmail, &l.Features, &l.Notes, &l.Status, &l.State,
		&l.IssuedAt, &l.ExpiresAt, &l.RevokedAt, &l.KeyID, &l.SignedMessage, &l.Signature, &l.CreatedBy, &l.CreatedAt)
	if l.Features == nil {
		l.Features = []string{}
	}
	return l, err
}

func (s *Store) CreateLicense(ctx context.Context, l License) error {
	_, err := s.db.Exec(ctx, `INSERT INTO licenses
		(id, product_id, payload, license_key, customer_name, customer_email, features, notes,
		 issued_at, expires_at, kid, signed_message, signature, created_by)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
		l.ID, l.ProductID, l.Payload, l.LicenseKey, l.CustomerName, l.CustomerEmail, l.Features, l.Notes,
		l.IssuedAt, l.ExpiresAt, l.KeyID, l.SignedMessage, l.Signature, l.CreatedBy)
	return database.MapErr(err)
}

func (s *Store) License(ctx context.Context, id string) (License, error) {
	l, err := scanLicense(s.db.QueryRow(ctx, `SELECT `+licenseCols+`
		FROM licenses l JOIN products p ON p.id = l.product_id WHERE l.id = $1`, id))
	return l, database.MapErr(err)
}

func (s *Store) LicenseByKey(ctx context.Context, key string) (License, error) {
	l, err := scanLicense(s.db.QueryRow(ctx, `SELECT `+licenseCols+`
		FROM licenses l JOIN products p ON p.id = l.product_id WHERE l.license_key = $1`, key))
	return l, database.MapErr(err)
}

type LicenseFilter struct {
	Query     string
	State     string // active | revoked | expired | ""
	ProductID string
	Limit     int
	Offset    int
}

func (s *Store) ListLicenses(ctx context.Context, f LicenseFilter) ([]License, int, error) {
	q := strings.TrimSpace(f.Query)
	code := strings.ToUpper(strings.NewReplacer("-", "", " ", "").Replace(q))
	where := `
		WHERE ($1 = '' OR l.customer_name ILIKE '%' || $1 || '%' OR l.customer_email ILIKE '%' || $1 || '%'
		       OR ($2 <> '' AND (l.license_key LIKE '%' || $2 || '%' OR l.payload LIKE '%' || $2 || '%')))
		  AND ($3 = '' OR l.product_id::text = $3)
		  AND ($4 = '' OR $4 = CASE WHEN l.status = 'revoked' THEN 'revoked'
		                            WHEN l.expires_at IS NOT NULL AND l.expires_at <= now() THEN 'expired'
		                            ELSE 'active' END)`
	args := []any{q, code, f.ProductID, f.State}

	var total int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM licenses l `+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := s.db.Query(ctx, `SELECT `+licenseCols+` FROM licenses l JOIN products p ON p.id = l.product_id `+
		where+` ORDER BY l.created_at DESC LIMIT $5 OFFSET $6`, append(args, f.Limit, f.Offset)...)
	if err != nil {
		return nil, 0, err
	}
	out, err := pgx.CollectRows(rows, func(r pgx.CollectableRow) (License, error) { return scanLicense(r) })
	return out, total, err
}

func (s *Store) SetLicenseStatus(ctx context.Context, id, status string) error {
	tag, err := s.db.Exec(ctx, `UPDATE licenses SET status = $2,
		revoked_at = CASE WHEN $2 = 'revoked' THEN now() ELSE NULL END WHERE id = $1`, id, status)
	if err != nil {
		return database.MapErr(err)
	}
	if tag.RowsAffected() == 0 {
		return database.ErrNotFound
	}
	return nil
}

// ---- verifications & stats ----

func (s *Store) RecordVerification(ctx context.Context, licenseID *string, key, payload, result, ip string) error {
	_, err := s.db.Exec(ctx, `INSERT INTO verifications (license_id, license_key, payload, result, ip) VALUES ($1,$2,$3,$4,$5)`,
		licenseID, key, payload, result, ip)
	return err
}

type Verification struct {
	LicenseID   *string   `json:"license_id"`
	LicenseKey  string    `json:"license_key"`
	Payload     string    `json:"payload"`
	Result      string    `json:"result"`
	ProductName *string   `json:"product_name"`
	Customer    *string   `json:"customer"`
	CreatedAt   time.Time `json:"created_at"`
}

type DayCount struct {
	Day   string `json:"day"`
	Count int    `json:"count"`
}

type Stats struct {
	Licenses       int            `json:"licenses"`
	Active         int            `json:"active"`
	Revoked        int            `json:"revoked"`
	Expired        int            `json:"expired"`
	ExpiringSoon   int            `json:"expiring_soon"`
	Products       int            `json:"products"`
	Verifications  int            `json:"verifications_24h"`
	FailedVerifies int            `json:"failed_verifications_24h"`
	Issued         []DayCount     `json:"issued_by_day"`
	Recent         []Verification `json:"recent_verifications"`
}

func (s *Store) Stats(ctx context.Context) (Stats, error) {
	var st Stats
	err := s.db.QueryRow(ctx, `
		SELECT count(*),
		       count(*) FILTER (WHERE status = 'active' AND (expires_at IS NULL OR expires_at > now())),
		       count(*) FILTER (WHERE status = 'revoked'),
		       count(*) FILTER (WHERE status = 'active' AND expires_at <= now()),
		       count(*) FILTER (WHERE status = 'active' AND expires_at > now() AND expires_at <= now() + interval '30 days'),
		       (SELECT count(*) FROM products),
		       (SELECT count(*) FROM verifications WHERE created_at > now() - interval '24 hours'),
		       (SELECT count(*) FROM verifications WHERE created_at > now() - interval '24 hours' AND result <> 'valid')
		FROM licenses`).
		Scan(&st.Licenses, &st.Active, &st.Revoked, &st.Expired, &st.ExpiringSoon, &st.Products, &st.Verifications, &st.FailedVerifies)
	if err != nil {
		return st, err
	}

	rows, err := s.db.Query(ctx, `
		SELECT to_char(d, 'YYYY-MM-DD'), count(l.id)
		FROM generate_series(current_date - 13, current_date, interval '1 day') d
		LEFT JOIN licenses l ON l.created_at::date = d::date
		GROUP BY d ORDER BY d`)
	if err != nil {
		return st, err
	}
	if st.Issued, err = pgx.CollectRows(rows, pgx.RowToStructByPos[DayCount]); err != nil {
		return st, err
	}

	rows, err = s.db.Query(ctx, `
		SELECT v.license_id, v.license_key, v.payload, v.result, p.name, NULLIF(l.customer_name, ''), v.created_at
		FROM verifications v
		LEFT JOIN licenses l ON l.id = v.license_id
		LEFT JOIN products p ON p.id = l.product_id
		ORDER BY v.created_at DESC LIMIT 8`)
	if err != nil {
		return st, err
	}
	st.Recent, err = pgx.CollectRows(rows, pgx.RowToStructByPos[Verification])
	return st, err
}

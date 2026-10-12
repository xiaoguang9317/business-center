CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username      text NOT NULL UNIQUE,
    name          text NOT NULL DEFAULT '',
    password_hash text NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- Public halves of every signing key ever used, so licenses keep verifying
-- after the active key is rotated.
CREATE TABLE signing_keys (
    kid        text PRIMARY KEY,
    public_key bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL,
    code        text NOT NULL UNIQUE,
    description text NOT NULL DEFAULT '',
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE licenses (
    id             uuid PRIMARY KEY,
    product_id     uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    payload        text NOT NULL CHECK (length(payload) = 16),
    license_key    text NOT NULL UNIQUE CHECK (length(license_key) = 16),
    customer_name  text NOT NULL DEFAULT '',
    customer_email text NOT NULL DEFAULT '',
    features       text[] NOT NULL DEFAULT '{}',
    notes          text NOT NULL DEFAULT '',
    status         text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    issued_at      timestamptz NOT NULL,
    expires_at     timestamptz,
    revoked_at     timestamptz,
    kid            text NOT NULL REFERENCES signing_keys(kid),
    signed_message bytea NOT NULL,
    signature      bytea NOT NULL,
    created_by     uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX licenses_product_idx ON licenses (product_id);
CREATE INDEX licenses_created_idx ON licenses (created_at DESC);
CREATE INDEX licenses_payload_idx ON licenses (payload);

CREATE TABLE verifications (
    id          bigserial PRIMARY KEY,
    license_id  uuid REFERENCES licenses(id) ON DELETE CASCADE,
    license_key text NOT NULL DEFAULT '',
    payload     text NOT NULL DEFAULT '',
    result      text NOT NULL,
    ip          text NOT NULL DEFAULT '',
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX verifications_created_idx ON verifications (created_at DESC);

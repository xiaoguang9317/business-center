-- Two-factor authentication with an authenticator app (TOTP) and one-time
-- recovery codes.

ALTER TABLE users ADD COLUMN totp_secret bytea;                       -- AES-GCM sealed; set at setup
ALTER TABLE users ADD COLUMN totp_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN totp_last_step bigint NOT NULL DEFAULT 0; -- last accepted time step (no code reuse)

CREATE TABLE user_recovery_codes (
    id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash bytea NOT NULL,                                          -- sha256 of the normalised code
    used_at   timestamptz
);
CREATE INDEX user_recovery_codes_user_idx ON user_recovery_codes (user_id);

-- Sign-in sessions no longer expire: one lasts until it's signed out, revoked,
-- the password changes (token version) or the user is deactivated.
-- expires_at NULL = never; sessions that are still live keep going.
ALTER TABLE user_sessions ALTER COLUMN expires_at DROP NOT NULL;
UPDATE user_sessions SET expires_at = NULL WHERE revoked_at IS NULL AND expires_at > now();

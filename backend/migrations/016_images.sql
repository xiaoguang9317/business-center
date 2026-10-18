-- Uploaded images (up to 1 MB: photos, avatars, ticket attachments), kept in
-- the database so every server instance sees them. Owners keep the references:
-- users.avatar_id, calendar_connections.photo_id, job_profiles.photo_id,
-- tickets.image_ids (no foreign keys across modules; owners delete what they replace).
CREATE TABLE images (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    mime       text NOT NULL,
    data       bytea NOT NULL,
    size       integer NOT NULL CHECK (size BETWEEN 1 AND 1048576),
    created_by uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE users ADD COLUMN avatar_id uuid;
ALTER TABLE calendar_connections ADD COLUMN photo_id uuid;
ALTER TABLE job_profiles ADD COLUMN photo_id uuid;
ALTER TABLE tickets ADD COLUMN image_ids uuid[] NOT NULL DEFAULT '{}';

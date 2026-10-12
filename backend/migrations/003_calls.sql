-- Call Manager module: connected Google calendars, connect invites, interviews.

-- One row per person whose Google Calendar is connected (read-only).
CREATE TABLE calendar_connections (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    person_name   text NOT NULL,
    email         text NOT NULL,
    google_sub    text NOT NULL UNIQUE,         -- Google account id; reconnecting updates the row
    color         smallint NOT NULL DEFAULT 0,  -- index into the UI's person palette
    refresh_token bytea NOT NULL,               -- AES-GCM sealed
    status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'error')),
    last_error    text NOT NULL DEFAULT '',
    last_synced_at timestamptz,
    connected_by  uuid REFERENCES users(id) ON DELETE SET NULL,
    connected_at  timestamptz NOT NULL DEFAULT now()
);

-- A link sent to a person so they can connect their own calendar.
CREATE TABLE calendar_invites (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash    bytea NOT NULL UNIQUE,        -- sha256 of the token in the link (lookup)
    token_sealed  bytea NOT NULL,               -- AES-GCM sealed token, so the link can be copied again
    person_name   text NOT NULL,
    email_hint    text NOT NULL DEFAULT '',
    is_self       boolean NOT NULL DEFAULT false, -- "Connect my calendar": not listed, short-lived
    oauth_state   text UNIQUE,                  -- set when the person starts the Google flow
    state_expires_at timestamptz,
    connection_id uuid REFERENCES calendar_connections(id) ON DELETE SET NULL,
    created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    expires_at    timestamptz NOT NULL,
    used_at       timestamptz
);

CREATE TABLE interviews (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title            text NOT NULL,
    candidate_name   text NOT NULL,
    candidate_email  text NOT NULL DEFAULT '',
    connection_id    uuid REFERENCES calendar_connections(id) ON DELETE SET NULL, -- interviewer's calendar
    interviewer_name text NOT NULL DEFAULT '',
    starts_at        timestamptz NOT NULL,
    ends_at          timestamptz NOT NULL CHECK (ends_at > starts_at),
    location         text NOT NULL DEFAULT '',  -- room, phone number or meeting URL
    status           text NOT NULL DEFAULT 'scheduled'
                     CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show')),
    notes            text NOT NULL DEFAULT '',
    created_by       uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX interviews_starts_idx ON interviews (starts_at);
CREATE INDEX interviews_connection_idx ON interviews (connection_id);

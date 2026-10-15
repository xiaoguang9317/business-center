-- Job Applications module: candidate profiles, the mailboxes that belong to
-- each profile, and applications found in those mailboxes (or added by hand).

CREATE TABLE job_profiles (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name  text NOT NULL,
    location   text NOT NULL DEFAULT '',
    role       text NOT NULL DEFAULT '',          -- target role, e.g. "Senior Go Developer"
    color      smallint NOT NULL DEFAULT 0,       -- index into the UI palette
    notes      text NOT NULL DEFAULT '',
    created_by uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- connection_id points at a Call Manager mailbox; no foreign key, because
-- modules own their tables (a disconnected mailbox simply stops syncing).
CREATE TABLE job_profile_mailboxes (
    profile_id     uuid NOT NULL REFERENCES job_profiles(id) ON DELETE CASCADE,
    connection_id  uuid NOT NULL,
    last_synced_at timestamptz,
    last_error     text NOT NULL DEFAULT '',
    PRIMARY KEY (profile_id, connection_id)
);
-- a mailbox belongs to one profile, so its applications are counted once
CREATE UNIQUE INDEX job_profile_mailboxes_connection_key ON job_profile_mailboxes (connection_id);

CREATE TABLE job_applications (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id    uuid NOT NULL REFERENCES job_profiles(id) ON DELETE CASCADE,
    stage         text NOT NULL DEFAULT 'applied' CHECK (stage IN ('applied', 'interview', 'rejected', 'offer')),
    company       text NOT NULL DEFAULT '',
    title         text NOT NULL DEFAULT '',       -- job title or the email subject
    source        text NOT NULL DEFAULT '',       -- LinkedIn, Indeed, Greenhouse, … or "manual"
    occurred_at   timestamptz NOT NULL,           -- when it was applied / heard back
    connection_id uuid,                           -- mailbox it was found in (NULL = added by hand)
    message_id    text,
    subject       text NOT NULL DEFAULT '',
    from_addr     text NOT NULL DEFAULT '',
    created_by    uuid REFERENCES users(id) ON DELETE SET NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (connection_id, message_id)
);
CREATE INDEX job_applications_profile_time_idx ON job_applications (profile_id, occurred_at);
CREATE INDEX job_applications_time_idx ON job_applications (occurred_at);

-- Time Management module: each user's own categories (what they spend time
-- on, with an optional daily goal) and time entries (a timer run, or time
-- added by hand). Everything belongs to one user and is only visible to them.

CREATE TABLE time_categories (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name               text NOT NULL,
    icon               text NOT NULL DEFAULT 'clock',     -- an icon key known to the UI
    color              smallint NOT NULL DEFAULT 0,       -- index into the UI palette (0–7)
    daily_goal_minutes integer NOT NULL DEFAULT 0 CHECK (daily_goal_minutes BETWEEN 0 AND 1440), -- 0 = no goal
    position           integer NOT NULL DEFAULT 0,        -- display order
    archived           boolean NOT NULL DEFAULT false,    -- hidden from the tracker, kept in reports
    created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX time_categories_name_key ON time_categories (user_id, lower(name));

CREATE TABLE time_entries (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_id uuid NOT NULL REFERENCES time_categories(id) ON DELETE CASCADE,
    started_at  timestamptz NOT NULL,
    ended_at    timestamptz,                               -- NULL = the timer is running
    note        text NOT NULL DEFAULT '',
    created_at  timestamptz NOT NULL DEFAULT now(),
    CHECK (ended_at IS NULL OR ended_at > started_at)
);
CREATE INDEX time_entries_user_time_idx ON time_entries (user_id, started_at);
CREATE INDEX time_entries_category_idx ON time_entries (category_id);
-- one running timer per user
CREATE UNIQUE INDEX time_entries_running_key ON time_entries (user_id) WHERE ended_at IS NULL;

-- users who already got the starter categories (so deleting them all doesn't bring them back)
CREATE TABLE time_users (
    user_id   uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    seeded_at timestamptz NOT NULL DEFAULT now()
);

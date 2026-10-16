-- Ticket Management replaces Time Management (011): drop its tables if they
-- were ever created.
DROP TABLE IF EXISTS time_entries;
DROP TABLE IF EXISTS time_categories;
DROP TABLE IF EXISTS time_users;

-- Each user's own tickets (tasks / goals), each planned for one period: a
-- day, a week, a month or a year. period_start is the period's first day —
-- the day itself, its Monday, the 1st of the month, or January 1.
CREATE TABLE tickets (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    period       text NOT NULL CHECK (period IN ('day', 'week', 'month', 'year')),
    period_start date NOT NULL,
    title        text NOT NULL,
    notes        text NOT NULL DEFAULT '',
    status       text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
    priority     text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
    tag          text NOT NULL DEFAULT '',          -- optional label, e.g. "English"
    position     integer NOT NULL DEFAULT 0,        -- order inside its period
    done_at      timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tickets_user_period_idx ON tickets (user_id, period, period_start);

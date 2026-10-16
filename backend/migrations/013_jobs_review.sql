-- Job Applications: where a rejection happened, the resume's ATS score and
-- matched industry (recorded at the interview stage), and a history of every
-- stage change.

-- the step a rejected application was turned down at:
-- application review, intro (first) interview, technical interview, final round
ALTER TABLE job_applications ADD COLUMN rejected_step text CHECK (rejected_step IN ('application', 'intro', 'tech', 'final'));
ALTER TABLE job_applications ADD COLUMN ats_score smallint CHECK (ats_score BETWEEN 0 AND 100);
ALTER TABLE job_applications ADD COLUMN industry text NOT NULL DEFAULT '';

CREATE TABLE job_application_events (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id uuid NOT NULL REFERENCES job_applications(id) ON DELETE CASCADE,
    from_stage     text,                 -- NULL for the first event (the application itself)
    to_stage       text NOT NULL,
    rejected_step  text,                 -- set when to_stage = 'rejected'
    at             timestamptz NOT NULL DEFAULT now(),
    created_by     uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX job_application_events_app_idx ON job_application_events (application_id, at);

-- existing applications: their start, and (when it moved on) where they stand now — the date of that change is unknown
INSERT INTO job_application_events (application_id, from_stage, to_stage, at)
    SELECT id, NULL, 'applied', occurred_at FROM job_applications;

-- Job Applications: an application still at "applied" with no change for two
-- months is rejected automatically. auto_rejected marks it (cleared when it's
-- changed by hand); history events mark the automatic step.
ALTER TABLE job_applications ADD COLUMN auto_rejected boolean NOT NULL DEFAULT false;
ALTER TABLE job_application_events ADD COLUMN auto boolean NOT NULL DEFAULT false;
CREATE INDEX job_applications_stale_idx ON job_applications (occurred_at) WHERE stage = 'applied';

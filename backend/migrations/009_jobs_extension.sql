-- Job Applications: applications are captured by the browser extension (the
-- job page URL) instead of scanning mail; more stages, set by hand.

ALTER TABLE job_applications DROP CONSTRAINT IF EXISTS job_applications_stage_check;
ALTER TABLE job_applications ADD CONSTRAINT job_applications_stage_check
    CHECK (stage IN ('applied', 'interview', 'tech', 'final', 'offer', 'rejected'));

ALTER TABLE job_applications ADD COLUMN url text NOT NULL DEFAULT '';          -- the job page
ALTER TABLE job_applications ADD COLUMN domain text NOT NULL DEFAULT '';       -- e.g. boards.greenhouse.io
ALTER TABLE job_applications ADD COLUMN tld text NOT NULL DEFAULT '';          -- e.g. .io (groups unknown sites)
ALTER TABLE job_applications ADD COLUMN source_kind text NOT NULL DEFAULT '';  -- ats | board | other | manual | mail
ALTER TABLE job_applications ADD COLUMN external_id text;                      -- the tool's generationId
CREATE UNIQUE INDEX job_applications_external_key ON job_applications (profile_id, external_id) WHERE external_id IS NOT NULL;
UPDATE job_applications SET source_kind = CASE WHEN connection_id IS NULL THEN 'manual' ELSE 'mail' END;

-- one extension key per profile (sha256; the key itself is shown once)
ALTER TABLE job_profiles ADD COLUMN ext_token_hash bytea UNIQUE;
ALTER TABLE job_profiles ADD COLUMN ext_token_created_at timestamptz;
ALTER TABLE job_profiles ADD COLUMN ext_last_used_at timestamptz;

-- mail scanning is gone
ALTER TABLE job_profile_mailboxes DROP COLUMN last_synced_at;
ALTER TABLE job_profile_mailboxes DROP COLUMN last_error;

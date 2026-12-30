ALTER TABLE job_applications
  ADD COLUMN IF NOT EXISTS is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'web',
  ADD COLUMN IF NOT EXISTS external_ref TEXT,
  ADD COLUMN IF NOT EXISTS promoted_at TIMESTAMPTZ;

ALTER TABLE job_applications
  DROP CONSTRAINT IF EXISTS job_applications_source_chk;

ALTER TABLE job_applications
  ADD CONSTRAINT job_applications_source_chk CHECK (source IN ('web', 'muse'));

CREATE UNIQUE INDEX IF NOT EXISTS job_applications_user_external_ref_uidx
  ON job_applications (user_id, LOWER(external_ref))
  WHERE external_ref IS NOT NULL AND BTRIM(external_ref) <> '';

CREATE INDEX IF NOT EXISTS job_applications_user_draft_active_idx
  ON job_applications (user_id, updated_at DESC, created_at DESC)
  WHERE is_draft = TRUE AND archived_at IS NULL;

CREATE INDEX IF NOT EXISTS job_applications_user_live_active_idx
  ON job_applications (user_id, applied_at DESC, created_at DESC)
  WHERE is_draft = FALSE AND archived_at IS NULL;

CREATE INDEX IF NOT EXISTS job_applications_user_job_url_lower_idx
  ON job_applications (user_id, LOWER(job_url))
  WHERE job_url IS NOT NULL AND BTRIM(job_url) <> '';

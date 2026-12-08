ALTER TABLE job_applications
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS job_applications_user_active_applied_idx
  ON job_applications (user_id, applied_at DESC, created_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS job_applications_user_archived_idx
  ON job_applications (user_id, archived_at DESC, applied_at DESC, created_at DESC)
  WHERE archived_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS job_applications_open_applied_idx
  ON job_applications (applied_at)
  WHERE archived_at IS NULL AND status NOT IN ('REJECTED', 'WITHDRAWN');

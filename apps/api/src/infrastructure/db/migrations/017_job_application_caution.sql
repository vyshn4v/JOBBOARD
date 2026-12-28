ALTER TABLE job_applications
  ADD COLUMN IF NOT EXISTS cautioned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS caution_reason TEXT;

ALTER TABLE job_applications
  DROP CONSTRAINT IF EXISTS job_applications_caution_consistency_chk;

ALTER TABLE job_applications
  ADD CONSTRAINT job_applications_caution_consistency_chk CHECK (
    cautioned_at IS NOT NULL OR caution_reason IS NULL
  );

CREATE INDEX IF NOT EXISTS job_applications_user_company_cautioned_idx
  ON job_applications (user_id, company_id, cautioned_at DESC)
  WHERE cautioned_at IS NOT NULL;

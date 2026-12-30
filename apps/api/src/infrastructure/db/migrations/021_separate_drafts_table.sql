CREATE TABLE IF NOT EXISTS job_application_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  website_id UUID REFERENCES company_websites(id) ON DELETE SET NULL,
  resume_id UUID REFERENCES resumes(id) ON DELETE SET NULL,
  job_title TEXT NOT NULL,
  job_url TEXT,
  status TEXT NOT NULL DEFAULT 'SAVED',
  applied_at DATE NOT NULL DEFAULT CURRENT_DATE,
  salary_range TEXT,
  work_mode TEXT,
  location TEXT,
  notes TEXT,
  source TEXT NOT NULL DEFAULT 'web',
  external_ref TEXT,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT job_application_drafts_status_chk CHECK (
    status IN (
      'SAVED',
      'APPLIED',
      'SCREENING',
      'TAKE_HOME_ASSIGNMENT',
      'INTERVIEW',
      'HOLD',
      'OFFER',
      'REJECTED',
      'WITHDRAWN'
    )
  ),
  CONSTRAINT job_application_drafts_source_chk CHECK (source IN ('web', 'muse'))
);

CREATE TABLE IF NOT EXISTS job_application_draft_hrs (
  draft_id UUID NOT NULL REFERENCES job_application_drafts(id) ON DELETE CASCADE,
  hr_contact_id UUID NOT NULL REFERENCES hr_contacts(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (draft_id, hr_contact_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS job_application_drafts_user_external_ref_uidx
  ON job_application_drafts (user_id, LOWER(external_ref))
  WHERE external_ref IS NOT NULL AND BTRIM(external_ref) <> '';

CREATE INDEX IF NOT EXISTS job_application_drafts_user_active_idx
  ON job_application_drafts (user_id, updated_at DESC, created_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS job_application_drafts_user_archived_idx
  ON job_application_drafts (user_id, archived_at DESC, updated_at DESC, created_at DESC)
  WHERE archived_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS job_application_drafts_company_id_idx
  ON job_application_drafts (company_id);

CREATE INDEX IF NOT EXISTS job_application_drafts_website_id_idx
  ON job_application_drafts (website_id);

CREATE INDEX IF NOT EXISTS job_application_drafts_resume_id_idx
  ON job_application_drafts (resume_id);

CREATE INDEX IF NOT EXISTS job_application_drafts_user_job_url_lower_idx
  ON job_application_drafts (user_id, LOWER(job_url))
  WHERE job_url IS NOT NULL AND BTRIM(job_url) <> '';

CREATE INDEX IF NOT EXISTS job_application_draft_hrs_hr_id_idx
  ON job_application_draft_hrs (hr_contact_id);

INSERT INTO job_application_drafts (
  id,
  user_id,
  company_id,
  website_id,
  resume_id,
  job_title,
  job_url,
  status,
  applied_at,
  salary_range,
  work_mode,
  location,
  notes,
  source,
  external_ref,
  archived_at,
  created_at,
  updated_at
)
SELECT
  j.id,
  j.user_id,
  j.company_id,
  j.website_id,
  j.resume_id,
  j.job_title,
  j.job_url,
  j.status,
  j.applied_at,
  j.salary_range,
  j.work_mode,
  j.location,
  j.notes,
  j.source,
  j.external_ref,
  j.archived_at,
  j.created_at,
  j.updated_at
FROM job_applications j
WHERE j.is_draft = TRUE
ON CONFLICT (id) DO NOTHING;

INSERT INTO job_application_draft_hrs (draft_id, hr_contact_id, is_primary, created_at)
SELECT jah.job_application_id, jah.hr_contact_id, jah.is_primary, jah.created_at
FROM job_application_hrs jah
INNER JOIN job_applications j ON j.id = jah.job_application_id
WHERE j.is_draft = TRUE
ON CONFLICT (draft_id, hr_contact_id) DO NOTHING;

DELETE FROM job_applications WHERE is_draft = TRUE;

DROP INDEX IF EXISTS job_applications_user_draft_active_idx;
DROP INDEX IF EXISTS job_applications_user_live_active_idx;

ALTER TABLE job_applications
  DROP COLUMN IF EXISTS is_draft;

CREATE INDEX IF NOT EXISTS job_applications_user_active_applied_idx
  ON job_applications (user_id, applied_at DESC, created_at DESC)
  WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS job_application_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_application_id UUID NOT NULL REFERENCES job_applications(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT job_application_notes_content_chk CHECK (BTRIM(content) <> '')
);

CREATE INDEX IF NOT EXISTS job_application_notes_job_created_idx
  ON job_application_notes (job_application_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS job_application_notes_user_idx
  ON job_application_notes (user_id);

INSERT INTO job_application_notes (job_application_id, user_id, content, created_at)
SELECT j.id, j.user_id, BTRIM(j.notes), COALESCE(j.updated_at, j.created_at, NOW())
FROM job_applications j
WHERE j.notes IS NOT NULL
  AND BTRIM(j.notes) <> ''
  AND NOT EXISTS (
    SELECT 1
    FROM job_application_notes n
    WHERE n.job_application_id = j.id
  );

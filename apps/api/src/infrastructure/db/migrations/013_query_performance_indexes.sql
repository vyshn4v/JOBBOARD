CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS job_applications_job_title_trgm_idx
  ON job_applications USING gin (job_title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS job_applications_location_trgm_idx
  ON job_applications USING gin (location gin_trgm_ops)
  WHERE location IS NOT NULL;

CREATE INDEX IF NOT EXISTS companies_name_trgm_idx
  ON companies USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS hr_contacts_full_name_trgm_idx
  ON hr_contacts USING gin (full_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS hr_contacts_email_trgm_idx
  ON hr_contacts USING gin (email gin_trgm_ops)
  WHERE email IS NOT NULL;

CREATE INDEX IF NOT EXISTS leetcode_catalog_title_trgm_idx
  ON leetcode_catalog_questions USING gin (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS leetcode_catalog_slug_trgm_idx
  ON leetcode_catalog_questions USING gin (title_slug gin_trgm_ops);

CREATE INDEX IF NOT EXISTS leetcode_catalog_topic_tags_gin_idx
  ON leetcode_catalog_questions USING gin (topic_tags jsonb_path_ops);

ALTER TABLE leetcode_catalog_questions
  ADD COLUMN IF NOT EXISTS frontend_question_num INTEGER
  GENERATED ALWAYS AS (
    NULLIF(REGEXP_REPLACE(frontend_question_id, '[^0-9]', '', 'g'), '')::int
  ) STORED;

CREATE INDEX IF NOT EXISTS leetcode_catalog_frontend_num_idx
  ON leetcode_catalog_questions (frontend_question_num ASC NULLS LAST, title ASC);

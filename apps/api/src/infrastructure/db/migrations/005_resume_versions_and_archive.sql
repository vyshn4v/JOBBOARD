ALTER TABLE resumes
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS base_file_name TEXT,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

UPDATE resumes
SET base_file_name = LOWER(
  REGEXP_REPLACE(
    REGEXP_REPLACE(file_name, '(.+)_v[0-9]+(\.[^.]+)$', '\1\2', 'i'),
    '(.+)_v[0-9]+$',
    '\1',
    'i'
  )
)
WHERE base_file_name IS NULL;

ALTER TABLE resumes
  ALTER COLUMN base_file_name SET NOT NULL;

CREATE INDEX IF NOT EXISTS resumes_user_base_file_version_idx
  ON resumes (user_id, LOWER(base_file_name), version DESC);

CREATE INDEX IF NOT EXISTS resumes_user_active_idx
  ON resumes (user_id, created_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS resumes_user_archived_idx
  ON resumes (user_id, archived_at DESC, created_at DESC)
  WHERE archived_at IS NOT NULL;

ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS companies_user_active_idx
  ON companies (user_id, name ASC, created_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS companies_user_archived_idx
  ON companies (user_id, archived_at DESC, name ASC)
  WHERE archived_at IS NOT NULL;

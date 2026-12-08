ALTER TABLE hr_contacts
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS hr_contacts_user_active_idx
  ON hr_contacts (user_id, full_name ASC, created_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX IF NOT EXISTS hr_contacts_user_archived_idx
  ON hr_contacts (user_id, archived_at DESC, full_name ASC)
  WHERE archived_at IS NOT NULL;

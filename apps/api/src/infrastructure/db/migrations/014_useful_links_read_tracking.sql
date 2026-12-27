ALTER TABLE useful_links
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS useful_links_user_parent_read_idx
  ON useful_links (user_id, parent_id, read_at)
  WHERE parent_id IS NULL;

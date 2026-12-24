ALTER TABLE useful_links
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES useful_links(id) ON DELETE CASCADE;

ALTER TABLE useful_links
  DROP CONSTRAINT IF EXISTS useful_links_no_self_parent;

ALTER TABLE useful_links
  ADD CONSTRAINT useful_links_no_self_parent CHECK (parent_id IS NULL OR parent_id <> id);

CREATE INDEX IF NOT EXISTS useful_links_user_parent_created_idx
  ON useful_links (user_id, parent_id, created_at ASC, id ASC);

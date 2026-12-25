ALTER TABLE hacker_news_stories
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

ALTER TABLE hacker_news_digest_state
  ADD COLUMN IF NOT EXISTS last_sync_error TEXT;

CREATE INDEX IF NOT EXISTS hacker_news_stories_unread_idx
  ON hacker_news_stories (posted_at DESC NULLS LAST, first_seen_at DESC, rank ASC)
  WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS hacker_news_stories_unemailed_idx
  ON hacker_news_stories (posted_at DESC NULLS LAST, first_seen_at DESC, rank ASC)
  WHERE emailed_at IS NULL;

CREATE INDEX IF NOT EXISTS hacker_news_stories_recent_idx
  ON hacker_news_stories (posted_at DESC NULLS LAST, first_seen_at DESC, rank ASC);

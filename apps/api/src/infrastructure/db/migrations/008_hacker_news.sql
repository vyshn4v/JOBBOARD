CREATE TABLE IF NOT EXISTS hacker_news_stories (
  hn_id TEXT PRIMARY KEY,
  rank INTEGER NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  domain TEXT,
  points INTEGER,
  author TEXT,
  posted_at TIMESTAMPTZ,
  age_text TEXT,
  comments_count INTEGER,
  on_front_page BOOLEAN NOT NULL DEFAULT TRUE,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  emailed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS hacker_news_stories_front_page_rank_idx
  ON hacker_news_stories (on_front_page, rank ASC);

CREATE INDEX IF NOT EXISTS hacker_news_stories_pending_email_idx
  ON hacker_news_stories (rank ASC)
  WHERE on_front_page = TRUE AND emailed_at IS NULL;

CREATE TABLE IF NOT EXISTS hacker_news_digest_state (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_synced_at TIMESTAMPTZ,
  last_emailed_at TIMESTAMPTZ,
  last_digest_date TEXT,
  last_run_error TEXT
);

INSERT INTO hacker_news_digest_state (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

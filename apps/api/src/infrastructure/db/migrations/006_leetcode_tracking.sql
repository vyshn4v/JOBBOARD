CREATE TABLE IF NOT EXISTS leetcode_catalog_meta (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  remote_total INTEGER NOT NULL DEFAULT 0,
  latest_frontend_id TEXT,
  last_checked_at TIMESTAMPTZ,
  last_synced_at TIMESTAMPTZ
);

INSERT INTO leetcode_catalog_meta (id, remote_total)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS leetcode_catalog_questions (
  title_slug TEXT PRIMARY KEY,
  frontend_question_id TEXT NOT NULL,
  title TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('EASY', 'MEDIUM', 'HARD')),
  track TEXT NOT NULL CHECK (track IN ('JS', 'SQL')),
  topic_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ac_rate NUMERIC(5,2),
  is_paid_only BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS leetcode_catalog_track_diff_idx
  ON leetcode_catalog_questions (track, difficulty);

CREATE INDEX IF NOT EXISTS leetcode_catalog_frontend_id_idx
  ON leetcode_catalog_questions (frontend_question_id);

CREATE TABLE IF NOT EXISTS leetcode_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  frontend_question_id TEXT,
  title TEXT NOT NULL,
  title_slug TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('EASY', 'MEDIUM', 'HARD')),
  track TEXT NOT NULL CHECK (track IN ('JS', 'SQL')),
  topic_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  ac_rate NUMERIC(5,2),
  is_paid_only BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO', 'ATTEMPTED', 'SOLVED')),
  daily_task_date DATE,
  solved_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS leetcode_questions_user_slug_lower_uidx
  ON leetcode_questions (user_id, LOWER(title_slug));

CREATE INDEX IF NOT EXISTS leetcode_questions_user_dashboard_idx
  ON leetcode_questions (user_id, track, difficulty, status);

CREATE INDEX IF NOT EXISTS leetcode_questions_user_daily_idx
  ON leetcode_questions (user_id, daily_task_date)
  WHERE daily_task_date IS NOT NULL;

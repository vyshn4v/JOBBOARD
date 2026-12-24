CREATE TABLE IF NOT EXISTS interview_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  prompt_details TEXT,
  difficulty TEXT CHECK (difficulty IS NULL OR difficulty IN ('EASY', 'MEDIUM', 'HARD')),
  solution_markdown TEXT,
  solution_provider TEXT,
  solution_model TEXT,
  solution_generated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS interview_questions_user_updated_idx
  ON interview_questions (user_id, updated_at DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS interview_questions_user_solved_idx
  ON interview_questions (user_id, solution_generated_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS interview_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS interview_tags_user_slug_uidx
  ON interview_tags (user_id, LOWER(slug));

CREATE TABLE IF NOT EXISTS interview_question_tags (
  question_id UUID NOT NULL REFERENCES interview_questions(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES interview_tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (question_id, tag_id)
);

CREATE INDEX IF NOT EXISTS interview_question_tags_tag_idx
  ON interview_question_tags (tag_id, question_id);

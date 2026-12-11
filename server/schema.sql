CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text NOT NULL,
  recovery_hash text NOT NULL,
  role text CHECK (role IN ('student','teacher')),
  level text NOT NULL DEFAULT 'A1' CHECK (level IN ('A1','A2','B1','B2','C1','C2')),
  goal integer NOT NULL DEFAULT 1 CHECK (goal BETWEEN 1 AND 10),
  timezone text NOT NULL DEFAULT 'Europe/Moscow',
  sound boolean NOT NULL DEFAULT true,
  age smallint,
  school_status text,
  school_grade smallint,
  CONSTRAINT accounts_student_profile_details CHECK (
    (age IS NULL OR age BETWEEN 1 AND 120)
    AND (role IS NOT DISTINCT FROM 'student' OR (age IS NULL AND school_status IS NULL AND school_grade IS NULL))
    AND CASE school_status
      WHEN 'school' THEN school_grade IS NOT NULL AND school_grade BETWEEN 1 AND 11
      WHEN 'not_in_school' THEN school_grade IS NULL
      ELSE school_status IS NULL AND school_grade IS NULL
    END
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS saved_words (
  user_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE, word_id text NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(), origin_context jsonb, PRIMARY KEY(user_id,word_id)
);
CREATE INDEX IF NOT EXISTS saved_words_user_recent ON saved_words(user_id,saved_at DESC,word_id);
CREATE TABLE IF NOT EXISTS attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  assignment_id uuid, kind text NOT NULL, study_key text NOT NULL, title text NOT NULL, level text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]', answers jsonb NOT NULL DEFAULT '[]', messages jsonb NOT NULL DEFAULT '[]',
  position integer NOT NULL DEFAULT 0, finished boolean NOT NULL DEFAULT false, score integer NOT NULL DEFAULT 0,
  show_answers boolean NOT NULL DEFAULT true, topic text, class_id uuid, practice_day date,
  created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS attempts_by_user ON attempts(user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS completed_conversations_user_recent ON attempts(user_id,created_at DESC,id) WHERE kind='conversation' AND finished;
CREATE UNIQUE INDEX IF NOT EXISTS attempts_one_open ON attempts(user_id,study_key) WHERE NOT finished;
CREATE INDEX IF NOT EXISTS attempts_by_assignment ON attempts(assignment_id,user_id);
CREATE TABLE IF NOT EXISTS activity_days (
  user_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE, day date NOT NULL,
  completed integer NOT NULL DEFAULT 1, PRIMARY KEY(user_id,day)
);
CREATE TABLE IF NOT EXISTS rate_buckets (
  bucket text PRIMARY KEY, hits integer NOT NULL, expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_buckets_expire ON rate_buckets(expires_at);
CREATE TABLE IF NOT EXISTS media_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  mime text NOT NULL, body bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS speech_cache (
  digest text PRIMARY KEY, audio bytea NOT NULL, expires_at timestamptz NOT NULL
);

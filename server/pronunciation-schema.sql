CREATE TABLE IF NOT EXISTS pronunciation_checks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 attempt_id uuid NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
 item_index integer NOT NULL CHECK(item_index>=0),
 audio_digest text NOT NULL,
 transcript text NOT NULL,
 assessment jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(attempt_id,item_index,audio_digest)
);
ALTER TABLE preferences ADD COLUMN IF NOT EXISTS accent text NOT NULL DEFAULT 'en-GB';

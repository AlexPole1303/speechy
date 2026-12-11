ALTER TABLE speechy_web.accounts
  ADD COLUMN IF NOT EXISTS live_cancelled_ids uuid[] NOT NULL DEFAULT '{}'::uuid[]
  CHECK (cardinality(live_cancelled_ids) <= 16);

CREATE TABLE IF NOT EXISTS speechy_web.live_calls (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES speechy_web.accounts(id) ON DELETE CASCADE,
  attempt_id uuid NOT NULL REFERENCES speechy_web.attempts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  provider_id text
);
ALTER TABLE speechy_web.live_calls ADD COLUMN IF NOT EXISTS selection jsonb;
CREATE INDEX IF NOT EXISTS live_calls_open_user ON speechy_web.live_calls(user_id,created_at) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS live_calls_history_user ON speechy_web.live_calls(user_id,ended_at DESC) WHERE ended_at IS NOT NULL;
ALTER TABLE speechy_web.live_calls ENABLE ROW LEVEL SECURITY;
DO $policy$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='speechy_web_app') THEN
   GRANT SELECT, INSERT, UPDATE ON speechy_web.live_calls TO speechy_web_app;
   IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='speechy_web' AND tablename='live_calls' AND policyname='server_calls') THEN
     CREATE POLICY server_calls ON speechy_web.live_calls TO speechy_web_app USING (true) WITH CHECK (true);
   END IF;
 END IF;
END
$policy$;

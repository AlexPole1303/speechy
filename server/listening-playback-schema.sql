CREATE TABLE IF NOT EXISTS speechy_web.listening_playbacks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id uuid NOT NULL REFERENCES speechy_web.attempts(id) ON DELETE CASCADE,
  item_index integer NOT NULL CHECK (item_index >= 0),
  request_id uuid NOT NULL,
  position_ms integer NOT NULL DEFAULT 0 CHECK (position_ms >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  served_at timestamptz,
  closed_at timestamptz,
  completed boolean NOT NULL DEFAULT false,
  UNIQUE (attempt_id,item_index,request_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS listening_one_active ON speechy_web.listening_playbacks(attempt_id,item_index) WHERE closed_at IS NULL;
CREATE TABLE IF NOT EXISTS speechy_web.listening_audio_assets (
  attempt_id uuid NOT NULL REFERENCES speechy_web.attempts(id) ON DELETE CASCADE,
  item_index integer NOT NULL CHECK (item_index >= 0),
  mime text NOT NULL,
  body bytea NOT NULL,
  PRIMARY KEY (attempt_id,item_index)
);
ALTER TABLE speechy_web.listening_audio_assets
  ADD COLUMN IF NOT EXISTS preparation_id uuid,
  ADD COLUMN IF NOT EXISTS preparing_until timestamptz;
ALTER TABLE speechy_web.listening_playbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE speechy_web.listening_audio_assets ENABLE ROW LEVEL SECURITY;
DO $policies$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='speechy_web_app') THEN
    GRANT SELECT, INSERT, UPDATE ON speechy_web.listening_playbacks, speechy_web.listening_audio_assets TO speechy_web_app;
    IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='speechy_web' AND tablename='listening_playbacks' AND policyname='server_playbacks') THEN
      CREATE POLICY server_playbacks ON speechy_web.listening_playbacks TO speechy_web_app USING (true) WITH CHECK (true);
    END IF;
    IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='speechy_web' AND tablename='listening_audio_assets' AND policyname='server_listening_assets') THEN
      CREATE POLICY server_listening_assets ON speechy_web.listening_audio_assets TO speechy_web_app USING (true) WITH CHECK (true);
    END IF;
  END IF;
END
$policies$;

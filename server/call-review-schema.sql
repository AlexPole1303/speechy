ALTER TABLE speechy_web.live_calls
  ADD COLUMN IF NOT EXISTS selection jsonb,
  ADD COLUMN IF NOT EXISTS listening_notes jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS learning_review jsonb;
CREATE INDEX IF NOT EXISTS live_calls_history_user ON speechy_web.live_calls(user_id,ended_at DESC) WHERE ended_at IS NOT NULL;

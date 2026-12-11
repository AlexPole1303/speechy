CREATE TABLE IF NOT EXISTS telegram_accounts (
  telegram_id bigint PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE REFERENCES accounts ON DELETE CASCADE,
  linked_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS telegram_logins (
  challenge text PRIMARY KEY,
  device_hash text NOT NULL,
  owner_id uuid REFERENCES accounts ON DELETE CASCADE,
  telegram_id bigint,
  display_name text,
  approved boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 minutes'
);
-- Old handoffs expire normally; only version 2 can issue a new session.
ALTER TABLE telegram_logins ADD COLUMN IF NOT EXISTS protocol smallint NOT NULL DEFAULT 1;
ALTER TABLE telegram_logins ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE telegram_logins ADD COLUMN IF NOT EXISTS device_label text NOT NULL DEFAULT '';
ALTER TABLE telegram_logins ADD COLUMN IF NOT EXISTS return_hash text;
ALTER TABLE telegram_logins ADD COLUMN IF NOT EXISTS pair_hash text;
ALTER TABLE telegram_logins ADD COLUMN IF NOT EXISTS returned_at timestamptz;
ALTER TABLE telegram_logins ADD COLUMN IF NOT EXISTS consumed_at timestamptz;
CREATE INDEX IF NOT EXISTS telegram_logins_device ON telegram_logins (device_hash, expires_at);
CREATE INDEX IF NOT EXISTS telegram_logins_expiry ON telegram_logins (expires_at);
CREATE TABLE IF NOT EXISTS telegram_webapp_assertions (
  assertion_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS telegram_webapp_assertions_expiry ON telegram_webapp_assertions (expires_at);

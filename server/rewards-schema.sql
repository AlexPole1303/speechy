CREATE TABLE IF NOT EXISTS account_badges (
  user_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  badge_id text NOT NULL,
  bonus_xp integer NOT NULL CHECK (bonus_xp >= 0),
  credited boolean NOT NULL DEFAULT false,
  earned_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz,
  PRIMARY KEY (user_id,badge_id)
);

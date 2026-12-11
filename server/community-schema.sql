CREATE TABLE IF NOT EXISTS class_materials (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),class_id uuid NOT NULL REFERENCES learning_classes ON DELETE CASCADE,
 title text NOT NULL,body text NOT NULL DEFAULT '',url text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS materials_by_class ON class_materials(class_id,created_at DESC);
CREATE TABLE IF NOT EXISTS class_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),class_id uuid NOT NULL REFERENCES learning_classes ON DELETE CASCADE,
 author_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,client_id uuid NOT NULL,text text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(class_id,author_id,client_id)
);
CREATE INDEX IF NOT EXISTS messages_by_class ON class_messages(class_id,created_at DESC);
CREATE TABLE IF NOT EXISTS class_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),class_id uuid NOT NULL REFERENCES learning_classes ON DELETE CASCADE,
 title text NOT NULL,note text NOT NULL DEFAULT '', starts_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS events_by_class ON class_events(class_id,starts_at);
CREATE TABLE IF NOT EXISTS preferences (
 user_id uuid PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, theme text NOT NULL DEFAULT 'light', language text NOT NULL DEFAULT 'ru', voice text NOT NULL DEFAULT 'marin',
 reminders boolean NOT NULL DEFAULT false, reminder_time text NOT NULL DEFAULT '19:00', weekdays smallint[] NOT NULL DEFAULT '{1,3,5}'
);
CREATE TABLE IF NOT EXISTS favorites (
 user_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,word_id text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,word_id)
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE, endpoint_hash text NOT NULL UNIQUE,
 subscription jsonb NOT NULL, last_sent date, in_flight timestamptz
);

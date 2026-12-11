CREATE TABLE IF NOT EXISTS learning_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 90),
  code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS class_members (
  class_id uuid NOT NULL REFERENCES learning_classes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, user_id)
);
CREATE INDEX IF NOT EXISTS class_members_by_user ON class_members(user_id, class_id);

CREATE TABLE IF NOT EXISTS lesson_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '',
  level text NOT NULL DEFAULT 'A2',
  items jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(items) = 'array'),
  blocks jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(blocks) = 'array'),
  source text NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lesson_drafts_by_owner ON lesson_drafts(owner_id, updated_at DESC);
ALTER TABLE lesson_drafts ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE lesson_drafts ADD COLUMN IF NOT EXISTS skill text NOT NULL DEFAULT 'auto';
ALTER TABLE lesson_drafts ADD COLUMN IF NOT EXISTS variants jsonb NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(variants) = 'object');
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS adaptation text NOT NULL DEFAULT 'main'
  CHECK (adaptation IN ('main','support','challenge','review','foundation'));

CREATE TABLE IF NOT EXISTS lesson_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES learning_classes(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  lesson_id uuid REFERENCES lesson_drafts(id) ON DELETE SET NULL,
  snapshot jsonb NOT NULL,
  scope text NOT NULL CHECK (scope IN ('class','students')),
  target_ids uuid[] NOT NULL DEFAULT '{}',
  due timestamptz,
  max_attempts integer NOT NULL DEFAULT 1 CHECK (max_attempts BETWEEN 1 AND 30),
  show_answers boolean NOT NULL DEFAULT true,
  publish_token uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, publish_token, class_id),
  CHECK ((scope = 'class' AND cardinality(target_ids) = 0)
    OR (scope = 'students' AND cardinality(target_ids) > 0))
);
CREATE INDEX IF NOT EXISTS lesson_assignments_by_class ON lesson_assignments(class_id, created_at DESC);
CREATE INDEX IF NOT EXISTS lesson_assignments_by_lesson ON lesson_assignments(lesson_id);

ALTER TABLE lesson_drafts ADD COLUMN IF NOT EXISTS topic text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS class_subgroups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES learning_classes(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 90),
  version integer NOT NULL DEFAULT 1,
  UNIQUE (class_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS class_subgroups_name ON class_subgroups(class_id,lower(name));
CREATE TABLE IF NOT EXISTS class_subgroup_members (
  class_id uuid NOT NULL,
  subgroup_id uuid NOT NULL,
  user_id uuid NOT NULL,
  PRIMARY KEY (subgroup_id,user_id),
  FOREIGN KEY (class_id,subgroup_id) REFERENCES class_subgroups(class_id,id) ON DELETE CASCADE,
  FOREIGN KEY (class_id,user_id) REFERENCES class_members(class_id,user_id) ON DELETE CASCADE
);
ALTER TABLE lesson_drafts ADD COLUMN IF NOT EXISTS generation_settings jsonb NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(generation_settings) = 'object');

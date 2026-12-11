CREATE TABLE IF NOT EXISTS lexicon (
 id text PRIMARY KEY,term text NOT NULL,norm text NOT NULL,ipa text NOT NULL DEFAULT '',meaning text NOT NULL,ru_index text NOT NULL,
 senses jsonb NOT NULL,pos text NOT NULL DEFAULT '',frequency real NOT NULL DEFAULT 0,band smallint NOT NULL DEFAULT 0,practice boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS lex_term ON lexicon(norm text_pattern_ops);
CREATE INDEX IF NOT EXISTS lex_ru ON lexicon USING gin(to_tsvector('simple',ru_index));
CREATE INDEX IF NOT EXISTS lex_bank ON lexicon(band, id) WHERE practice;
CREATE TABLE IF NOT EXISTS lex_reverse (term text PRIMARY KEY,targets jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS lex_reverse_terms ON lex_reverse(term text_pattern_ops);
CREATE TABLE IF NOT EXISTS catalog_sizes (id text PRIMARY KEY, entries integer NOT NULL);
CREATE TABLE IF NOT EXISTS skill_ratings (user_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,skill text NOT NULL,rating int NOT NULL,observations int NOT NULL DEFAULT 0, PRIMARY KEY(user_id,skill));
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS xp integer NOT NULL DEFAULT 0;

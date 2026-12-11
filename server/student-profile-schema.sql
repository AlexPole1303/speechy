-- Existing accounts retain nulls. Run before deploying server/auth.js.
BEGIN;
SET LOCAL search_path TO speechy_web, pg_catalog;
ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS age smallint,
  ADD COLUMN IF NOT EXISTS school_status text,
  ADD COLUMN IF NOT EXISTS school_grade smallint;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'accounts'::regclass
      AND conname = 'accounts_student_profile_details'
  ) THEN
    ALTER TABLE accounts ADD CONSTRAINT accounts_student_profile_details CHECK (
      (age IS NULL OR age BETWEEN 1 AND 120)
      AND (role IS NOT DISTINCT FROM 'student' OR (age IS NULL AND school_status IS NULL AND school_grade IS NULL))
      AND CASE school_status
        WHEN 'school' THEN school_grade IS NOT NULL AND school_grade BETWEEN 1 AND 11
        WHEN 'not_in_school' THEN school_grade IS NULL
        ELSE school_status IS NULL AND school_grade IS NULL
      END
    );
  END IF;
END
$migration$;
COMMIT;

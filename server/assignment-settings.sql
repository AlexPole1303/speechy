ALTER TABLE speechy_web.lesson_assignments
  ADD COLUMN IF NOT EXISTS available_from timestamptz,
  ADD COLUMN IF NOT EXISTS shuffle_exercises boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS feedback_mode text CHECK (feedback_mode IN ('score','correctness','answers','explanations'));
ALTER TABLE speechy_web.attempts
  ADD COLUMN IF NOT EXISTS feedback_mode text CHECK (feedback_mode IN ('score','correctness','answers','explanations'));
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='speechy_web.lesson_assignments'::regclass
                 AND conname='assignment_open_before_due') THEN
    ALTER TABLE speechy_web.lesson_assignments ADD CONSTRAINT assignment_open_before_due
      CHECK (available_from IS NULL OR due IS NULL OR available_from < due);
  END IF;
END $$;

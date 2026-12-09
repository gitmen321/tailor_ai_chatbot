ALTER TABLE public.machine_docs
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';

-- Add/replace a check constraint enforcing allowed values
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'machine_docs_source_check'
  ) THEN
    ALTER TABLE public.machine_docs DROP CONSTRAINT machine_docs_source_check;
  END IF;

  ALTER TABLE public.machine_docs
    ADD CONSTRAINT machine_docs_source_check
    CHECK (source IN ('manual', 'learned'));
END $$;;

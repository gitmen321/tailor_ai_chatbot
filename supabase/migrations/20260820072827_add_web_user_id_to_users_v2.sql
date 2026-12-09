ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS web_user_id text;

-- Uniqueness for web users (ignore NULLs)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND indexname = 'users_web_user_id_key'
  ) THEN
    CREATE UNIQUE INDEX users_web_user_id_key
      ON public.users (web_user_id)
      WHERE web_user_id IS NOT NULL;
  END IF;
END $$;;

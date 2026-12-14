-- Machine identity is brand plus model. The existing manual alias remains
-- available through the explicit similar-model confirmation in chat.
ALTER TABLE public.machine_docs
  ADD COLUMN machine_brand text,
  ADD COLUMN machine_key text,
  ADD COLUMN source_url text,
  ADD COLUMN source_hash text,
  ADD COLUMN question_hash text,
  ADD COLUMN source_job_id uuid;

UPDATE public.machine_docs
SET machine_brand = 'Usha', machine_key = 'usha|usha quick stitch'
WHERE machine_model = 'usha-quick-stitch' AND source = 'manual';

-- Legacy learned answers have no source evidence and stay account-private.
CREATE INDEX machine_docs_shared_key_idx ON public.machine_docs (machine_key)
  WHERE owner_auth_user_id IS NULL;
CREATE UNIQUE INDEX machine_docs_shared_manual_dedupe_idx
  ON public.machine_docs (machine_key, source_hash)
  WHERE owner_auth_user_id IS NULL AND source = 'manual' AND source_hash IS NOT NULL;
CREATE UNIQUE INDEX machine_docs_shared_learned_dedupe_idx
  ON public.machine_docs (machine_key, source_hash, question_hash)
  WHERE owner_auth_user_id IS NULL AND source = 'learned' AND source_hash IS NOT NULL;

CREATE TABLE public.machine_knowledge_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  machine_key text NOT NULL,
  machine_brand text NOT NULL,
  machine_model text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('discovery', 'upload', 'url')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'complete', 'failed')),
  source_url text,
  storage_path text,
  source_hash text,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  last_error text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX machine_knowledge_discovery_once
  ON public.machine_knowledge_jobs (machine_key) WHERE kind = 'discovery';
CREATE UNIQUE INDEX machine_knowledge_url_once
  ON public.machine_knowledge_jobs (machine_key, source_url) WHERE kind = 'url';
CREATE UNIQUE INDEX machine_knowledge_upload_once
  ON public.machine_knowledge_jobs (machine_key, source_hash, created_by) WHERE kind = 'upload';
CREATE INDEX machine_knowledge_pending_idx
  ON public.machine_knowledge_jobs (next_attempt_at, created_at)
  WHERE status IN ('pending', 'processing');
ALTER TABLE public.machine_knowledge_jobs ENABLE ROW LEVEL SECURITY;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('machine-guides', 'machine-guides', false, 5242880,
  ARRAY['application/pdf', 'text/plain', 'text/markdown'])
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.claim_machine_knowledge_job()
RETURNS SETOF public.machine_knowledge_jobs
LANGUAGE sql VOLATILE SET search_path = public
AS $$
  UPDATE public.machine_knowledge_jobs AS job
  SET status = 'processing', attempts = attempts + 1,
      lease_until = now() + interval '5 minutes', updated_at = now()
  WHERE job.id = (
    SELECT id FROM public.machine_knowledge_jobs
    WHERE (status = 'pending' AND next_attempt_at <= now())
       OR (status = 'processing' AND lease_until < now())
    ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED
  ) RETURNING job.*;
$$;
REVOKE ALL ON FUNCTION public.claim_machine_knowledge_job() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_machine_knowledge_job() TO service_role;

CREATE OR REPLACE FUNCTION public.match_shared_machine_docs(
  query_embedding public.vector, match_machine_key text, match_count integer DEFAULT 4,
  requesting_user_id uuid DEFAULT NULL
)
RETURNS TABLE(id bigint, content text, similarity double precision, source text, source_url text)
LANGUAGE sql STABLE SET search_path = public
AS $$
  WITH candidates AS MATERIALIZED (
    SELECT md.id, md.content, md.embedding, md.source, md.source_url
    FROM public.machine_docs AS md
    WHERE md.machine_key = match_machine_key
      AND (md.owner_auth_user_id IS NULL OR md.owner_auth_user_id = requesting_user_id)
      AND md.embedding IS NOT NULL
  )
  SELECT c.id, c.content, 1 - (c.embedding <=> query_embedding) AS similarity,
         c.source, c.source_url
  FROM candidates AS c
  ORDER BY c.embedding <=> query_embedding LIMIT match_count;
$$;
REVOKE ALL ON FUNCTION public.match_shared_machine_docs(public.vector, text, integer, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_shared_machine_docs(public.vector, text, integer, uuid)
  TO service_role;

CREATE OR REPLACE FUNCTION public.list_shared_manual_models(match_brand text)
RETURNS TABLE(machine_model text)
LANGUAGE sql STABLE SET search_path = public
AS $$
  SELECT DISTINCT md.machine_model
  FROM public.machine_docs AS md
  WHERE md.source = 'manual' AND md.owner_auth_user_id IS NULL
    AND lower(trim(md.machine_brand)) = lower(trim(match_brand));
$$;
REVOKE ALL ON FUNCTION public.list_shared_manual_models(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_shared_manual_models(text) TO service_role;

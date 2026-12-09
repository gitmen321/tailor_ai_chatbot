CREATE TABLE public.tailor_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, owner_auth_user_id)
);

CREATE INDEX tailor_clients_owner_name_idx ON public.tailor_clients
  (owner_auth_user_id, lower(name));

CREATE TABLE public.tailor_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id uuid NOT NULL,
  garment_name text NOT NULL DEFAULT 'Stitching job'
    CHECK (length(btrim(garment_name)) BETWEEN 1 AND 120),
  measurements jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(measurements) = 'array'),
  fabric_color text NOT NULL DEFAULT '',
  style_notes text NOT NULL DEFAULT '',
  requirements text NOT NULL DEFAULT '',
  price_inr numeric(10,2) CHECK (price_inr >= 0),
  due_date date,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'in_progress', 'ready', 'delivered')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (client_id, owner_auth_user_id)
    REFERENCES public.tailor_clients(id, owner_auth_user_id) ON DELETE CASCADE
);

CREATE INDEX tailor_jobs_owner_client_idx ON public.tailor_jobs
  (owner_auth_user_id, client_id, updated_at DESC);

ALTER TABLE public.tailor_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tailor_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY tailor_clients_own ON public.tailor_clients
  FOR ALL TO authenticated
  USING (owner_auth_user_id = (SELECT auth.uid()))
  WITH CHECK (owner_auth_user_id = (SELECT auth.uid()));

CREATE POLICY tailor_jobs_own ON public.tailor_jobs
  FOR ALL TO authenticated
  USING (owner_auth_user_id = (SELECT auth.uid()))
  WITH CHECK (owner_auth_user_id = (SELECT auth.uid()));

REVOKE ALL ON public.tailor_clients, public.tailor_jobs FROM anon;
REVOKE ALL ON public.tailor_clients, public.tailor_jobs FROM authenticated;
GRANT ALL ON public.tailor_clients, public.tailor_jobs TO service_role;

-- =============================================================================
-- Super Admin · New debbit Pro business jobs (30 Nov 2026)
--
-- A super admin fills in the New business form; admin-pro-onboard saves one row here, status 'queued'. A small worker on the Pro VPS
-- (debbitOG infra/vps/onboard-worker.sh) asks pro-onboard-worker for the oldest queued job with its own key, runs
-- infra/vps/new-business.sh, and reports each step back. The website never gets rights on the server: it only writes this row.
--
-- owner_link holds the owner's one-time set-password link (valid 72 hours) until a super admin has seen it once; the function then
-- clears it. RLS is on with no policies and no grants, so only the Edge Functions (service role) reach the table. Safe to run again.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.pro_business_jobs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id       TEXT NOT NULL CHECK (shop_id ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  details       JSONB NOT NULL,
  status        TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
  steps         JSONB NOT NULL DEFAULT '[]'::jsonb,
  error         TEXT CHECK (char_length(error) <= 600),
  registry      JSONB,
  owner_link    TEXT CHECK (owner_link ~ '^https://[A-Za-z0-9.:-]+/#set-password=[A-Za-z0-9]+(&shop=[a-z0-9-]+)?$'),
  link_seen_by  TEXT,
  link_seen_at  TIMESTAMPTZ,
  attempts      INT NOT NULL DEFAULT 0,
  created_by    TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claimed_at    TIMESTAMPTZ,
  finished_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_pro_business_jobs_status ON public.pro_business_jobs (status, created_at);
CREATE INDEX IF NOT EXISTS idx_pro_business_jobs_created ON public.pro_business_jobs (created_at DESC);
-- One open job per business id at a time.
CREATE UNIQUE INDEX IF NOT EXISTS uq_pro_business_jobs_open ON public.pro_business_jobs (shop_id) WHERE status IN ('queued', 'running');

-- The worker takes the oldest queued job in one step, so two workers can never take the same one. A job left running for an hour
-- (the worker stopped part way) is taken again; new-business.sh carries on where it stopped.
CREATE OR REPLACE FUNCTION public.pro_claim_business_job() RETURNS SETOF public.pro_business_jobs LANGUAGE sql AS $$
  UPDATE public.pro_business_jobs SET status = 'running', claimed_at = NOW(), attempts = attempts + 1
   WHERE id = (SELECT id FROM public.pro_business_jobs WHERE status = 'queued' OR (status = 'running' AND claimed_at < NOW() - INTERVAL '60 minutes')
                ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
  RETURNING *;
$$;

ALTER TABLE public.pro_business_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pro_business_jobs FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.pro_claim_business_job() FROM PUBLIC, anon, authenticated;

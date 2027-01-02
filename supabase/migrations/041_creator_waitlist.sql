-- Run in Supabase Dashboard → SQL Editor → New Query
-- creator_waitlist: people who asked to join the creator program, from the
-- "Join the creator waitlist" popup. Holds contact details, so nothing here is
-- readable by clients: creators.joinWaitlist writes with the service role, and
-- rows are read in the Supabase dashboard.

CREATE TABLE IF NOT EXISTS public.creator_waitlist (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 100),
  -- Lowercased by the router, so one address is one row
  email         TEXT NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) <= 254),
  -- lib/creators/waitlist.ts PLATFORMS
  platforms     TEXT[] NOT NULL CHECK (
    cardinality(platforms) > 0
    AND platforms <@ ARRAY['instagram', 'tiktok', 'youtube', 'blog', 'other']
  ),
  links         TEXT[] NOT NULL CHECK (cardinality(links) BETWEEN 1 AND 5),
  -- lib/creators/waitlist.ts AUDIENCE_SIZES; NULL = not given
  audience_size TEXT CHECK (audience_size IN ('under_5k', '5k_25k', '25k_100k', 'over_100k')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS on with no policies: no client role can read or write a row
ALTER TABLE public.creator_waitlist ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.creator_waitlist FROM anon, authenticated;
GRANT ALL ON public.creator_waitlist TO service_role;

-- PostgREST caches the schema; reload it so the app sees the new table right away.
NOTIFY pgrst, 'reload schema';

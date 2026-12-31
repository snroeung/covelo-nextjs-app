-- Run this in Supabase Dashboard → SQL Editor → New Query (QA first, then production before merging).
--
-- Saved flights and stays move from browser storage onto the trip, so they follow the
-- traveller across devices and deployments. Each column is a JSON array of entries shaped
-- like the app's SavedItem (lib/bookmarks.ts): { id, item_id, title, saved_at, data,
-- booked? (flights), booking? and spend? (stays) }. The trips row policies already limit
-- each row to its owner, so no new policy is needed.

ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS saved_flights JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS saved_stays   JSONB NOT NULL DEFAULT '[]';

-- PostgREST caches the schema; reload it so the app sees the new columns right away.
NOTIFY pgrst, 'reload schema';

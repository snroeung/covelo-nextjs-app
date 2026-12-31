-- Run in Supabase Dashboard → SQL Editor → New Query
-- Card guide: card_catalog holds what the /cards page shows about each card (fee, points
-- currency, earn rates, biggest features). Admins edit it under Admin → Cards. The points
-- engine does not read it: portal rates and card ids stay in lib/points/types.ts.
--
-- Seed facts checked 2026-12-31: Capital One, Citi, Amex Gold and Platinum on the issuer's own
-- pages; Chase, Bilt and Amex Green through search results from the issuer's domain only. An existing row is
-- left alone, so re-running this never overwrites an admin's edit.

CREATE TABLE IF NOT EXISTS public.card_catalog (
  -- A lib/points/types.ts CardId for every card the points engine knows
  id              TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9_]{2,60}$'),
  issuer          TEXT NOT NULL CHECK (issuer IN ('chase', 'amex', 'c1', 'bilt', 'citi')),
  name            TEXT NOT NULL CHECK (length(btrim(name)) > 0),
  -- US dollars a year; NULL = not known yet, shown as a dash
  annual_fee      INTEGER CHECK (annual_fee >= 0),
  points_currency TEXT NOT NULL DEFAULT '',
  earn_rates      TEXT NOT NULL DEFAULT '',
  issuer_url      TEXT CHECK (issuer_url ~ '^https://'),
  -- A lib/cardImages.ts CARD_IMAGES key; NULL = drawn placeholder
  image_key       TEXT,
  -- [{ title, description, short_label }] in display order. The first three with a
  -- short_label also show on the back of the card.
  features        JSONB NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(features) = 'array'),
  sort_order      INTEGER NOT NULL DEFAULT 0,
  visible         BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Admin who last saved it; NULL = seeded
  updated_by      UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.card_catalog ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "card_catalog_public_read" ON public.card_catalog;
CREATE POLICY "card_catalog_public_read" ON public.card_catalog
  FOR SELECT
  USING (visible = true);

DROP POLICY IF EXISTS "card_catalog_admin_all" ON public.card_catalog;
CREATE POLICY "card_catalog_admin_all" ON public.card_catalog
  FOR ALL
  USING  ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- New tables are not exposed to the Data API by default; RLS above decides the rows.
-- updated_by is an admin's user id, so the public roles never get to read it.
REVOKE ALL ON public.card_catalog FROM anon, authenticated;
GRANT SELECT (id, issuer, name, annual_fee, points_currency, earn_rates, issuer_url, image_key,
              features, sort_order, visible, updated_at) ON public.card_catalog TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.card_catalog TO authenticated;
GRANT ALL ON public.card_catalog TO service_role;

DROP TRIGGER IF EXISTS card_catalog_updated_at ON public.card_catalog;
CREATE TRIGGER card_catalog_updated_at
  BEFORE UPDATE ON public.card_catalog
  FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

INSERT INTO public.card_catalog
  (id, issuer, name, annual_fee, points_currency, earn_rates, issuer_url, image_key, sort_order, features)
VALUES
  ('chase_preferred', 'chase', 'Sapphire Preferred', 95, 'Ultimate Rewards',
   '5x Chase Travel, 3x dining, streaming, online groceries, gas and EV charging, 2x other travel, 1x everything else',
   'https://creditcards.chase.com/rewards-credit-cards/sapphire/preferred', 'chase_preferred', 10,
   $j$[
     {"title": "Transfer partners", "description": "Move points to airline and hotel partners like United and Southwest, most at 1:1. World of Hyatt is 4:3.", "short_label": "Transfer partners"},
     {"title": "Dining and everyday points", "description": "3x on dining, streaming, online groceries, gas and EV charging.", "short_label": "3x dining and gas"},
     {"title": "Yearly hotel credit", "description": "Up to $100 back each account anniversary year on hotels booked through Chase Travel.", "short_label": "$100 yearly hotel credit"}
   ]$j$),
  ('c1_venture_x', 'c1', 'Venture X', 395, 'Capital One miles',
   '10x hotels and rental cars and 5x flights and vacation rentals through Capital One Travel, 2x everything else',
   'https://www.capitalone.com/credit-cards/venture-x/', 'c1_venture_x', 20,
   $j$[
     {"title": "Yearly travel credit", "description": "$300 each year toward bookings made through Capital One Travel.", "short_label": "$300 yearly travel credit"},
     {"title": "Anniversary bonus miles", "description": "10,000 miles every year, starting on your first anniversary.", "short_label": "10,000 anniversary miles"},
     {"title": "Airport lounges", "description": "Access to Capital One Lounges and participating Priority Pass lounges after you enroll.", "short_label": "Lounge access"},
     {"title": "Transfer partners", "description": "Move miles to airline and hotel partners.", "short_label": ""}
   ]$j$),
  ('amex_gold', 'amex', 'Gold', 325, 'Membership Rewards',
   '4x restaurants (up to $50,000 a year) and US supermarkets (up to $25,000 a year), 5x prepaid hotels through Amex Travel, 3x flights, 1x everything else',
   'https://www.americanexpress.com/us/credit-cards/card/gold-card/', 'amex_gold', 30,
   $j$[
     {"title": "Dining and groceries", "description": "4x at restaurants worldwide and at US supermarkets, up to a yearly cap on each.", "short_label": "4x dining and groceries"},
     {"title": "Monthly credits", "description": "Up to $10 a month in dining credits once you enroll, and $10 a month in Uber Cash when the card is in your Uber account.", "short_label": "Monthly credits"},
     {"title": "Resy credit", "description": "Up to $100 a year at US Resy restaurants, half in each half of the year. Enroll first.", "short_label": "$100 yearly Resy credit"},
     {"title": "Transfer partners", "description": "Move points to airline and hotel partners.", "short_label": ""}
   ]$j$),
  ('amex_platinum', 'amex', 'Platinum', 895, 'Membership Rewards',
   '5x flights booked direct or through Amex Travel (up to $500,000 a year) and prepaid hotels through Amex Travel, 1x everything else',
   'https://www.americanexpress.com/us/credit-cards/card/platinum/', 'amex_platinum', 40,
   $j$[
     {"title": "Airport lounges", "description": "Access to Centurion Lounges, Priority Pass lounges once you enroll, and other lounge networks.", "short_label": "Lounge access"},
     {"title": "Points on airfare", "description": "5x on flights booked directly with airlines or through Amex Travel.", "short_label": "5x flights"},
     {"title": "Yearly hotel credit", "description": "Up to $600 a year, half in each half of the year, on prepaid Fine Hotels + Resorts and Hotel Collection stays through Amex Travel.", "short_label": "$600 yearly hotel credit"},
     {"title": "Hotel elite status", "description": "Gold status with Hilton and Marriott after you enroll.", "short_label": ""}
   ]$j$),
  ('c1_venture', 'c1', 'Venture', 95, 'Capital One miles',
   '5x hotels, vacation rentals and rental cars through Capital One Travel, 2x everything else',
   'https://www.capitalone.com/credit-cards/venture/', 'c1_venture', 50,
   $j$[
     {"title": "Same miles on everything", "description": "2x miles on every purchase, no categories to track.", "short_label": "2x miles on everything"},
     {"title": "Transfer partners", "description": "Move miles to airline and hotel partners.", "short_label": "Transfer partners"},
     {"title": "Global Entry or TSA PreCheck", "description": "A statement credit of up to $120 toward the application fee.", "short_label": "Global Entry credit"}
   ]$j$),
  ('citi_strata_elite', 'citi', 'Strata Elite', 595, 'ThankYou points',
   '12x hotels, car rentals and attractions and 6x flights through Citi Travel, 6x restaurants on Friday and Saturday nights, 3x restaurants other times, 1.5x everything else',
   'https://www.citi.com/credit-cards/citi-strata-elite-credit-card', 'citi_strata_elite', 60,
   $j$[
     {"title": "Yearly hotel credit", "description": "$300 off one hotel stay of two nights or more each calendar year, booked through Citi Travel.", "short_label": "$300 yearly hotel credit"},
     {"title": "Airport lounges", "description": "Priority Pass membership, plus four Admirals Club passes each calendar year.", "short_label": "Lounge access"},
     {"title": "Transfer partners", "description": "Move ThankYou points to partners like American Airlines and JetBlue.", "short_label": "Transfer partners"},
     {"title": "Splurge credit", "description": "Up to $200 a year in credits at up to two brands you pick from Citi's list, such as Best Buy or Live Nation.", "short_label": ""}
   ]$j$),
  ('c1_savor', 'c1', 'Savor', 0, 'Capital One cash back',
   '8% Capital One Entertainment, 5% hotels, vacation rentals and rental cars through Capital One Travel, 3% dining, entertainment, streaming and grocery stores, 1% everything else',
   'https://www.capitalone.com/credit-cards/cash-back/savor/', 'c1_savor', 70,
   $j$[
     {"title": "Dining and entertainment", "description": "3% back on dining, entertainment and popular streaming services.", "short_label": "3% dining and entertainment"},
     {"title": "Groceries", "description": "3% back at grocery stores, not counting superstores like Walmart and Target.", "short_label": "3% groceries"},
     {"title": "No foreign transaction fees", "description": "Pay abroad without an added fee.", "short_label": "No foreign fees"}
   ]$j$),
  ('chase_freedom_unlimited', 'chase', 'Freedom Unlimited', 0, 'Ultimate Rewards',
   '5% Chase Travel, 3% dining and drugstores, 1.5% everything else',
   'https://creditcards.chase.com/cash-back-credit-cards/freedom/unlimited', 'chase_freedom_unlimited', 80,
   $j$[
     {"title": "Flat rate on everything", "description": "At least 1.5% back on every purchase.", "short_label": "1.5% on everything"},
     {"title": "Dining and drugstores", "description": "3% back on dining, including takeout and eligible delivery, and at drugstores.", "short_label": "3% dining and drugstores"},
     {"title": "Chase Travel", "description": "5% back on travel booked through Chase Travel.", "short_label": "5% Chase Travel"}
   ]$j$),
  ('amex_green', 'amex', 'Green', 150, 'Membership Rewards',
   '3x travel, transit and restaurants, 1x everything else',
   'https://www.americanexpress.com/us/credit-cards/card/green/', 'amex_green', 90,
   $j$[
     {"title": "Travel, transit and dining", "description": "3x on travel, transit and restaurants worldwide.", "short_label": "3x travel and dining"},
     {"title": "CLEAR+ credit", "description": "A yearly statement credit toward a CLEAR+ membership.", "short_label": "Yearly CLEAR+ credit"},
     {"title": "Transfer partners", "description": "Move points to airline and hotel partners.", "short_label": "Transfer partners"}
   ]$j$),
  ('chase_reserve', 'chase', 'Sapphire Reserve', 795, 'Ultimate Rewards',
   '8x Chase Travel, 4x flights and hotels booked direct, 3x dining, 1x everything else',
   'https://creditcards.chase.com/rewards-credit-cards/sapphire/reserve', NULL, 100,
   $j$[
     {"title": "Yearly travel credit", "description": "Up to $300 back each year on travel purchases, applied automatically.", "short_label": "$300 yearly travel credit"},
     {"title": "The Edit hotel credit", "description": "Up to $500 a year on stays from The Edit, Chase Travel's hotel collection.", "short_label": "$500 The Edit credit"},
     {"title": "Points on travel", "description": "8x through Chase Travel and 4x on flights and hotels booked direct.", "short_label": "8x Chase Travel"}
   ]$j$),
  ('citi_strata_premier', 'citi', 'Strata Premier', 95, 'ThankYou points',
   '10x hotels, car rentals and attractions through Citi Travel, 3x air travel, other hotels, restaurants, supermarkets, gas and EV charging, 1x everything else',
   'https://www.citi.com/credit-cards/citi-strata-premier-credit-card', NULL, 110,
   $j$[
     {"title": "3x on five categories", "description": "Air travel and hotels, restaurants, supermarkets, gas and EV charging.", "short_label": "3x travel, dining, groceries"},
     {"title": "Yearly hotel benefit", "description": "$100 off one hotel stay of $500 or more each calendar year, booked through Citi Travel.", "short_label": "$100 yearly hotel benefit"},
     {"title": "No foreign transaction fees", "description": "Pay abroad without an added fee.", "short_label": "No foreign fees"}
   ]$j$),
  ('bilt_palladium', 'bilt', 'Palladium', 495, 'Bilt Points',
   '2x everyday purchases, 4x hotels and 3x flights through Bilt Travel, up to 1.25x rent and mortgage',
   'https://www.bilt.com/card/palladium', NULL, 120,
   $j$[
     {"title": "Rent and mortgage points", "description": "Up to 1.25x on housing payments, based on how much else you spend on the card.", "short_label": "Points on rent"},
     {"title": "Airport lounges", "description": "Priority Pass membership.", "short_label": "Lounge access"},
     {"title": "Double points every day", "description": "2x on everyday purchases.", "short_label": "2x everyday"},
     {"title": "Yearly Bilt Cash", "description": "$600 in Bilt Cash each year from your first card anniversary in 2027, in place of the older hotel credit.", "short_label": ""}
   ]$j$),
  ('bilt_obsidian', 'bilt', 'Obsidian', 95, 'Bilt Points',
   '3x dining or groceries (your pick each year, groceries up to $25,000), 4x hotels and 3x flights through Bilt Travel, 2x other travel, up to 1.25x rent and mortgage',
   'https://www.bilt.com/card/obsidian', NULL, 130,
   $j$[
     {"title": "Rent and mortgage points", "description": "Up to 1.25x on housing payments, based on how much else you spend on the card.", "short_label": "Points on rent"},
     {"title": "Dining or groceries", "description": "3x on the one you pick each year.", "short_label": "3x dining or groceries"},
     {"title": "Transfer partners", "description": "Move points to airline and hotel partners.", "short_label": "Transfer partners"}
   ]$j$),
  ('bilt_blue', 'bilt', 'Blue', 0, 'Bilt Points',
   '1x everyday purchases, up to 1.25x rent and mortgage',
   'https://www.bilt.com/card/blue', NULL, 140,
   $j$[
     {"title": "Rent and mortgage points", "description": "Up to 1.25x on housing payments, based on how much else you spend on the card.", "short_label": "Points on rent"},
     {"title": "No annual fee", "description": "$0 a year, with no spending requirement.", "short_label": "No annual fee"},
     {"title": "Transfer partners", "description": "Move points to airline and hotel partners.", "short_label": "Transfer partners"}
   ]$j$)
ON CONFLICT (id) DO NOTHING;

-- PostgREST caches the schema; reload it so the app sees the new table right away.
NOTIFY pgrst, 'reload schema';

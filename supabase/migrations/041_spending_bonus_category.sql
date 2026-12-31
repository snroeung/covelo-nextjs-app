-- What a spending offer is for, so a card's long list of offers can be narrowed
-- (Cards page chips) and set in the offer editor. NULL = none of these; the
-- Cards page counts those under "Other".

ALTER TABLE public.spending_bonuses ADD COLUMN IF NOT EXISTS category TEXT;

ALTER TABLE public.spending_bonuses DROP CONSTRAINT IF EXISTS spending_bonuses_category_check;
ALTER TABLE public.spending_bonuses ADD CONSTRAINT spending_bonuses_category_check
  CHECK (category IN ('dining', 'travel', 'shopping', 'groceries'));

-- Fill the offers already here from the merchant's name. Anything not listed
-- (streaming, software, phone plans…) stays NULL. The updated_at trigger is
-- off for this: Discover shows that time, and these offers have not changed.
ALTER TABLE public.spending_bonuses DISABLE TRIGGER spending_bonuses_updated_at;

UPDATE public.spending_bonuses SET category = 'dining'
WHERE category IS NULL AND merchant_name ~* ('^(' || array_to_string(ARRAY[
  'auntie anne', 'bahia bowls', 'baked by melissa', 'baskin', 'blue bottle', 'boqueria', 'burger king', 'carrabba',
  'chipotle', 'chopt', 'cici', 'coffee bean', 'denny', 'dine in', 'dining$', 'doordash', 'dunkin', 'five napkin',
  'fleming', 'grand lux', 'grubhub', 'jamba', 'johnny rockets', 'joji box', 'just salad', 'kona grill', 'la colombe',
  'levaine', 'little caesars', 'longhorn', 'margaritaville$', 'mellow mushroom', 'moe''s', 'nothing bundt', 'outback',
  'p\.?f\.? chang', 'panera', 'park avenue tavern', 'parker and quinn', 'peet', 'pei wei', 'potbelly', 'restaurants?$',
  'seasons 52', 'shake shack', 'smashburger', 'starbucks', 'stk ', 'taco bell', 'uber eats', 'wahlburgers', 'wendy',
  'yard house'], '|') || ')');

UPDATE public.spending_bonuses SET category = 'groceries'
WHERE category IS NULL AND merchant_name ~* ('^(' || array_to_string(ARRAY[
  '7-eleven', 'athletic brewing', 'blue apron', 'chandon', 'cumberland', 'flav city', 'gatorade', 'grocer', 'hellofresh',
  'home chef', 'huel', 'hungryroot', 'instacart', 'lifeboost coffee', 'lindt', 'nuts\.com', 'sam''s club',
  'thrive market', 'whole foods', 'wine access', 'wine insiders'], '|') || ')');

UPDATE public.spending_bonuses SET category = 'travel'
WHERE category IS NULL AND (
  merchant_name ~* '\m(hotels?|resorts?|airlines?|air lines|airways|airfares?|cruises?|cruise line|car rental|rent[- ]a[- ]car|villas|vacations|safaris|lodge|chateaux|marriott)\M'
  OR merchant_name ~* ('^(' || array_to_string(ARRAY[
  'accor$', 'agoda', 'air canada', 'air france', 'air new zealand', 'airalo', 'allegiant', 'ama waterways',
  'ascend collection', 'atlantis', 'auberge', 'avianca', 'avis$', 'best western', 'booking\.com', 'brightline',
  'budget truck', 'caesars rewards', 'carey international', 'cheapoair', 'clear ?(\+|concierge)', 'cruise',
  'delta (skymiles|gift)', 'emirates', 'etihad', 'europcar', 'expedia', 'extended stay', 'fontainebleau', 'go rentals',
  'hertz', 'hilton', 'holiday inn', 'homes & villas', 'hyatt', 'ihg', 'italo', 'jetblue', 'klook', 'korean air',
  'lotte new york', 'luggage forward', 'lugless', 'lyft', 'mandarin oriental', 'margaritaville beach', 'omio',
  'onetravel', 'opal collection', 'orient express', 'ponant?', 'priceline', 'priority pass', 'ritz', 'rvshare', 'sixt',
  'st\. regis', 'trafalgar', 'transit', 'travel$', 'trip\.com', 'tripadvisor', 'turo', 'uber$', 'uber one', 'uniworld',
  'viator', 'vrbo', 'wyndham'], '|') || ')'));

UPDATE public.spending_bonuses SET category = 'shopping'
WHERE category IS NULL AND merchant_name ~* ('^(' || array_to_string(ARRAY[
  '800-flowers', 'adidas', 'ag1', 'aliexpress', 'amazon', 'apple$', 'arlo', 'at home', 'athleta', 'aventon', 'away$', 'bark$',
  'bed, bath', 'beis', 'best buy', 'billy$', 'bose', 'brixton', 'calvin klein', 'canon', 'caraway', 'carhartt',
  'carter''s', 'charles tr?ywhitt', 'chewy', 'citizen watch', 'club champion', 'cole haan', 'cozy earth', 'cvs',
  'david''s bridal', 'dell$', 'dior', 'disney store', 'dollar (general|tree)', 'dyson', 'ebay', 'eight sleep',
  'epicurean', 'ethan allen', 'etsy', 'fanatics', 'finishline', 'fragrance', 'gillette', 'gilt', 'glassesusa', 'goop',
  'gourmetgift', 'groupon', 'hallmark', 'home depot', 'hp$', 'hsn', 'hydro flask', 'hyperice', 'ikea', 'irobot', 'jbl',
  'jennifer fis', 'jins', 'kiwico', 'kylie', 'la roche', 'l[ae] bon marche', 'lensdirect', 'lg$', 'lids', 'logitech',
  'lululemon', 'macy', 'mattress firm', 'mejuri', 'meta store', 'michaels', 'muji', 'netgear', 'newegg', 'nfl shop',
  'nike', 'nordictrack', 'nordstrom', 'on inc', 'openfarm', 'ouai', 'oxo', 'pandora', 'paper source', 'peak design',
  'petco', 'petsmart', 'philosophy', 'pretty litter', 'primark', 'printemps', 'proactiv', 'pura$', 'qvc', 'rails$',
  'ray[- ]ban', 'rent the runway', 'salt & stone', 'saucony', 'sephora', 'shein', 'shop in france', 'skims',
  'sole fitness', 'sony', 'spirit halloween', 'stanley', 'stitch fix', 'sunglass hut', 'target$', 'teacovas', 'teleflora',
  'temu', 'the gps store', 'the home depot', 'theory', 'therabody', 'tile bar', 'tire agent', 'tnuck', 'tommy', 'tonal',
  'tory burch', 'tula', 'tumi', 'ugg$', 'under armour', 'unionbay', 'vans$', 'victoria''s secret', 'vince$',
  'vineyard vines', 'vitamix', 'walmart', 'warby parker', 'whatnot', 'zenni'], '|') || ')');

ALTER TABLE public.spending_bonuses ENABLE TRIGGER spending_bonuses_updated_at;

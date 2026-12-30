import { redis } from './redis';
import { isEnabled } from './feature-flags';
import { CACHE, cacheKeys } from './cache-config';
import { searchAirports, getStaticAirport } from './airports';

const GMAPS_KEY = process.env.GOOGLE_MAPS_API_KEY;

/** Places API (New) base — the single Google generation used across this module. */
const PLACES_V1 = 'https://places.googleapis.com/v1';

export interface PlaceSuggestion {
  placeId: string;
  description: string;
}

export interface PlaceLatLng {
  latitude: number;
  longitude: number;
  name: string;
}

interface RawPrediction {
  place_id: string;
  description: string;
  types?: string[];
}

/**
 * Shared fetch behind Places Autocomplete (New). Callers that only need
 * {placeId, description} should use getPlaceAutocomplete below; resolveCountryIso2
 * also needs the raw `types` array (to detect a country prediction), so it calls
 * this directly. Returns the legacy-shaped RawPrediction so downstream callers are
 * unchanged — only the HTTP call maps Autocomplete (New)'s response here.
 *
 * `types` maps to Autocomplete (New)'s `includedPrimaryTypes` (e.g. 'airport',
 * '(regions)' → 'country'); `components` was always 'country:XX' and maps to
 * `includedRegionCodes` (lowercased).
 */
async function fetchAutocompletePredictions(
  input: string,
  sessionToken: string,
  types?: string,
  components?: string,
): Promise<RawPrediction[]> {
  if (!GMAPS_KEY) throw new Error('GOOGLE_MAPS_API_KEY is not set');

  const body: Record<string, unknown> = { input, sessionToken, languageCode: 'en' };
  if (types) body.includedPrimaryTypes = [types === '(regions)' ? 'country' : types];
  if (components) {
    const iso2 = components.replace(/^country:/, '').toLowerCase();
    if (iso2) body.includedRegionCodes = [iso2];
  }

  const res = await fetch(`${PLACES_V1}/places:autocomplete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GMAPS_KEY,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    // Surface Google's reason (e.g. 403 PERMISSION_DENIED when "Places API (New)"
    // isn't enabled on the key) — the status alone hides the actionable detail.
    const detail = await res.text().catch(() => '');
    console.error('[places] Autocomplete (New) failed', { status: res.status, detail });
    throw new Error(`Places autocomplete failed: ${res.status}`);
  }

  const data = (await res.json()) as {
    suggestions?: Array<{
      placePrediction?: { placeId: string; text?: { text?: string }; types?: string[] };
    }>;
  };

  return (data.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter((p): p is NonNullable<typeof p> => Boolean(p?.placeId))
    .map((p) => ({ place_id: p.placeId, description: p.text?.text ?? '', types: p.types }));
}

/**
 * Calls Places Autocomplete API.
 * All autocomplete calls in a session share the same sessionToken — they are free.
 * Only the final Place Details call (getPlaceLatLng) is billed.
 */
export async function getPlaceAutocomplete(
  input: string,
  sessionToken: string,
  types?: string,
  components?: string,
): Promise<PlaceSuggestion[]> {
  const predictions = await fetchAutocompletePredictions(input, sessionToken, types, components);
  return predictions.map((p) => ({ placeId: p.place_id, description: p.description }));
}

/**
 * Resolves free text to an ISO-3166-1 alpha-2 country code, if it names a country.
 * Used as a fallback when an airport-restricted search finds nothing — e.g. "Japan"
 * doesn't match any airport's name directly. Uses its own session token so this
 * detection doesn't end the caller's billing session.
 */
async function resolveCountryIso2(input: string): Promise<string | null> {
  if (!GMAPS_KEY) throw new Error('GOOGLE_MAPS_API_KEY is not set');
  const sessionToken = crypto.randomUUID();

  const predictions = await fetchAutocompletePredictions(input, sessionToken, '(regions)');
  const top = predictions[0];
  if (!top || !top.types?.includes('country')) return null;

  const detailsUrl = new URL(`${PLACES_V1}/places/${encodeURIComponent(top.place_id)}`);
  detailsUrl.searchParams.set('sessionToken', sessionToken);

  const detailsRes = await fetch(detailsUrl.toString(), {
    headers: { 'X-Goog-Api-Key': GMAPS_KEY, 'X-Goog-FieldMask': 'addressComponents' },
  });
  if (!detailsRes.ok) return null;
  const detailsData = await detailsRes.json();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const countryComponent = (detailsData.addressComponents ?? []).find((c: any) =>
    c.types?.includes('country'),
  );
  return countryComponent?.shortText ?? null;
}

/**
 * Returns Google's top public airports (with IATA codes) for a country.
 * Cached in Redis for 24h — airport lists per country are effectively static.
 */
async function getAirportsInCountry(iso2: string): Promise<PlaceSuggestion[]> {
  const cacheKey = cacheKeys.countryAirports(iso2);

  if (isEnabled("integration:redis:places")) {
    try {
      const cached = await redis.get<PlaceSuggestion[]>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[places] Redis read failed, falling through to Places API:', err);
    }
  }

  const sessionToken = crypto.randomUUID();
  const result = await getPlaceAutocomplete('airport', sessionToken, 'airport', `country:${iso2}`);

  if (isEnabled("integration:redis:places")) {
    try {
      await redis.set(cacheKey, result, { ex: CACHE.countryAirports.ttl });
    } catch (err) {
      console.warn('[places] Redis write failed:', err);
    }
  }

  return result;
}

/**
 * Airport-mode autocomplete: matches the bundled public-airport list first (every
 * IATA code, so a bare code like "CUN" always resolves even when Google's fuzzy
 * text match on the airport name wouldn't surface it). Falls through to Google only
 * when nothing local matches — a direct name search, then a country-name search
 * (e.g. "Japan" → NRT, HND, KIX, ...).
 */
export async function getAirportsForQuery(input: string, sessionToken: string): Promise<PlaceSuggestion[]> {
  const staticMatches = searchAirports(input);
  if (staticMatches.length > 0) return staticMatches;

  if (!isEnabled("integration:google-places:places")) return [];

  const direct = await getPlaceAutocomplete(input, sessionToken, 'airport');
  if (direct.length > 0) return direct;

  const iso2 = await resolveCountryIso2(input);
  if (!iso2) return [];

  return getAirportsInCountry(iso2);
}

export interface NearestAirport extends PlaceLatLng {
  description: string;
  iataCode: string | undefined;
}

/**
 * Returns the most relevant airport for a given city name.
 * Uses Places Autocomplete with "airport" appended, picks the first result
 * that contains an IATA code, then resolves its lat/lng via Place Details.
 */
export async function getNearestAirport(cityName: string): Promise<NearestAirport> {
  const sessionToken = crypto.randomUUID();
  // Use only the primary city name (before the first comma) so autocomplete gets a clean,
  // short query — e.g. "Washington D.C., DC, USA" → "Washington D.C. airport"
  const cityShort = cityName.split(',')[0].trim();
  let suggestions = await getPlaceAutocomplete(`${cityShort} airport`, sessionToken, 'airport');

  // If no results, retry with first word only (e.g. "Washington airport")
  if (suggestions.length === 0) {
    const firstWord = cityShort.split(' ')[0];
    suggestions = await getPlaceAutocomplete(`${firstWord} airport`, sessionToken, 'airport');
  }

  // Prefer results that include an IATA code in the description
  const withIata = suggestions.filter((s) => /\([A-Z]{3}\)/.test(s.description));
  const chosen = withIata[0] ?? suggestions[0];
  if (!chosen) throw new Error(`No airport found for "${cityName}"`);

  const iataMatch = chosen.description.match(/\(([A-Z]{3})\)/);
  const iataCode = iataMatch?.[1];

  const latLng = await getPlaceLatLng(chosen.placeId, sessionToken);
  return { ...latLng, description: chosen.description, iataCode };
}

/**
 * Returns a Places API (New) photo resource name (`places/XXX/photos/YYY`) for a
 * place identified by name + address. The caller should construct a server-side
 * proxy URL from this name (e.g. /api/place-photo?ref=NAME) so the API key is
 * never exposed. Results are cached in Redis for 7 days.
 */
export async function getPlacePhoto(name: string, address: string): Promise<string | null> {
  if (!GMAPS_KEY) return null;

  const cacheKey = cacheKeys.placePhoto(name, address);

  if (isEnabled("integration:redis:places")) {
    try {
      const cached = await redis.get<string>(cacheKey);
      if (cached) return cached;
    } catch {
      // Redis unavailable — fall through to live API
    }
  }

  const findRes = await fetch(`${PLACES_V1}/places:searchText`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GMAPS_KEY,
      'X-Goog-FieldMask': 'places.photos',
    },
    body: JSON.stringify({ textQuery: `${name} ${address}`, pageSize: 1, languageCode: 'en' }),
  });
  if (!findRes.ok) return null;
  const findData = (await findRes.json()) as {
    places?: Array<{ photos?: Array<{ name?: string }> }>;
  };

  const photoRef: string | undefined = findData.places?.[0]?.photos?.[0]?.name;
  if (!photoRef) return null;

  if (isEnabled("integration:redis:places")) {
    try {
      await redis.set(cacheKey, photoRef, { ex: CACHE.placePhoto.ttl });
    } catch {
      // Redis unavailable — still return the result
    }
  }

  return photoRef;
}

/**
 * Returns lat/lng for a placeId.
 * Results are cached in Redis by placeId for 30 days — coordinates don't change,
 * so any user resolving the same place hits the cache, not the API.
 * Passing the sessionToken ends the billing session (this is the only billed call).
 */
export async function getPlaceLatLng(
  placeId: string,
  sessionToken: string,
): Promise<PlaceLatLng> {
  // Bundled airport pick — coordinates come from the static list, no Google call needed.
  const staticAirport = getStaticAirport(placeId);
  if (staticAirport) {
    return { latitude: staticAirport.lat, longitude: staticAirport.lon, name: staticAirport.name };
  }

  const cacheKey = cacheKeys.placeLatLng(placeId);

  // Cache hit — Redis failure is non-fatal; fall through to live API
  if (isEnabled("integration:redis:places")) {
    try {
      const cached = await redis.get<PlaceLatLng>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[places] Redis read failed, falling through to Places API:', err);
    }
  }

  // Cache miss → call Place Details (this call closes the session and is billed)
  if (!GMAPS_KEY) throw new Error('GOOGLE_MAPS_API_KEY is not set');

  const url = new URL(`${PLACES_V1}/places/${encodeURIComponent(placeId)}`);
  url.searchParams.set('sessionToken', sessionToken);

  const res = await fetch(url.toString(), {
    headers: { 'X-Goog-Api-Key': GMAPS_KEY, 'X-Goog-FieldMask': 'location,displayName' },
  });

  if (!res.ok) {
    console.error('[places] Place Details failed', { placeId, status: res.status });
    throw new Error(`Place details failed: ${res.status}`);
  }

  const data = await res.json();
  const result: PlaceLatLng = {
    latitude: data.location.latitude,
    longitude: data.location.longitude,
    name: data.displayName?.text ?? '',
  };

  // 30-day TTL — swallow write errors so the result is still returned
  if (isEnabled("integration:redis:places")) {
    try {
      await redis.set(cacheKey, result, { ex: CACHE.placeLatLng.ttl });
    } catch (err) {
      console.warn('[places] Redis write failed:', err);
    }
  }

  return result;
}

// ── Hotel reviews — Google Places API (New) ─────────────────────────────────
// Reviews are Google-only; Duffel's unattributed review data is not used.
// Google's terms allow storing the place ID indefinitely but forbid caching
// any other place content, so only the ID goes to Redis — reviews, rating and
// count are fetched live on every call.

/** Cached in place of an ID when a hotel has no trustworthy Google match. */
const NO_MATCH = 'none';
/** A Google place further than this from Duffel's coordinates is a different hotel. */
const MAX_MATCH_METERS = 500;
/** Every field here bills at Place Details Enterprise + Atmosphere — the extras add no cost. */
const REVIEW_FIELDS = 'id,displayName,location,rating,userRatingCount,reviews,reviewSummary,googleMapsUri,googleMapsLinks,movedPlaceId';

export interface GoogleReview {
  author: string;
  authorUri: string | null;
  authorPhotoUri: string | null;
  /** 1–5 stars */
  rating: number;
  text: string;
  relativeTime: string;
  visitDate: { year: number; month: number } | null;
  reviewUri: string | null;
  flagUri: string | null;
}

export interface GoogleHotelReviews {
  /** 1.0–5.0 */
  rating: number | null;
  ratingCount: number | null;
  mapsUri: string | null;
  reviewsUri: string | null;
  summary: { text: string; disclosure: string; flagUri: string | null } | null;
  reviews: GoogleReview[];
}

function metersBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** `undefined` = cache miss; `null` = cached "no match". */
async function readHotelPlaceId(key: string): Promise<string | null | undefined> {
  if (!isEnabled('integration:redis:places')) return undefined;
  try {
    const cached = await redis.get<string>(key);
    if (cached === null || cached === undefined) return undefined;
    return cached === NO_MATCH ? null : cached;
  } catch (err) {
    console.warn('[places] Redis read failed, falling through to Places API:', err);
    return undefined;
  }
}

async function writeHotelPlaceId(key: string, placeId: string | null): Promise<void> {
  if (!isEnabled('integration:redis:places')) return;
  try {
    await redis.set(key, placeId ?? NO_MATCH, { ex: CACHE.hotelGooglePlaceId.ttl });
  } catch (err) {
    console.warn('[places] Redis write failed:', err);
  }
}

/** Text Search (New) with an IDs-only field mask — the free, uncapped SKU. */
async function searchHotelPlaceId(name: string, lat: number, lng: number): Promise<string | null> {
  const res = await fetch(`${PLACES_V1}/places:searchText`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GMAPS_KEY!,
      'X-Goog-FieldMask': 'places.id,places.movedPlaceId',
    },
    body: JSON.stringify({
      textQuery: name,
      includedType: 'lodging',
      strictTypeFiltering: true,
      locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 300 } },
      pageSize: 1,
      languageCode: 'en',
    }),
  });
  if (!res.ok) throw new Error(`Places text search failed: ${res.status}`);
  const data = await res.json() as { places?: Array<{ id: string; movedPlaceId?: string }> };
  const top = data.places?.[0];
  return top ? (top.movedPlaceId ?? top.id) : null;
}

/**
 * Google place ID for a Duffel hotel, matched by name near its coordinates.
 * Cached for a year (Google's recommended refresh window); a miss is cached
 * as "none" so a hotel Google doesn't know isn't searched on every open.
 */
export async function findHotelGooglePlaceId(
  accommodationId: string,
  name: string,
  lat: number,
  lng: number,
): Promise<string | null> {
  const key = cacheKeys.hotelGooglePlaceId(accommodationId);
  const cached = await readHotelPlaceId(key);
  if (cached !== undefined) return cached;

  const placeId = await searchHotelPlaceId(name, lat, lng);
  await writeHotelPlaceId(key, placeId);
  return placeId;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function fetchPlaceReviews(placeId: string): Promise<any | 'not_found'> {
  const url = new URL(`${PLACES_V1}/places/${encodeURIComponent(placeId)}`);
  url.searchParams.set('languageCode', 'en');
  const res = await fetch(url.toString(), {
    headers: { 'X-Goog-Api-Key': GMAPS_KEY!, 'X-Goog-FieldMask': REVIEW_FIELDS },
  });
  if (res.status === 404) return 'not_found';
  if (!res.ok) throw new Error(`Place details failed: ${res.status}`);
  return res.json();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeReviews(raw: any): GoogleHotelReviews {
  const summary = raw.reviewSummary?.text?.text
    ? {
        text: raw.reviewSummary.text.text as string,
        disclosure: (raw.reviewSummary.disclosureText?.text ?? 'Summarized with Gemini') as string,
        flagUri: (raw.reviewSummary.flagContentUri ?? null) as string | null,
      }
    : null;
  return {
    rating: raw.rating ?? null,
    ratingCount: raw.userRatingCount ?? null,
    mapsUri: raw.googleMapsUri ?? null,
    reviewsUri: raw.googleMapsLinks?.reviewsUri ?? raw.reviewSummary?.reviewsUri ?? null,
    summary,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    reviews: ((raw.reviews ?? []) as any[]).map((r) => ({
      author: r.authorAttribution?.displayName ?? 'Google user',
      authorUri: r.authorAttribution?.uri ?? null,
      authorPhotoUri: r.authorAttribution?.photoUri ?? null,
      rating: r.rating ?? 0,
      text: r.text?.text ?? r.originalText?.text ?? '',
      relativeTime: r.relativePublishTimeDescription ?? '',
      visitDate: r.visitDate?.year && r.visitDate?.month ? { year: r.visitDate.year, month: r.visitDate.month } : null,
      reviewUri: r.googleMapsUri ?? null,
      flagUri: r.flagContentUri ?? null,
    })),
  };
}

/**
 * Live Google rating, review summary and up to 5 reviews for a Duffel hotel.
 * Billed per call (Place Details Enterprise + Atmosphere) and never cached —
 * call it only when the reviews are about to be seen. Returns null when the
 * flag is off or no Google place within 500 m matches.
 */
export async function getHotelGoogleReviews(
  accommodationId: string,
  name: string,
  lat: number,
  lng: number,
): Promise<GoogleHotelReviews | null> {
  if (!isEnabled('integration:google-places:reviews')) return null;
  if (!GMAPS_KEY) throw new Error('GOOGLE_MAPS_API_KEY is not set');
  const key = cacheKeys.hotelGooglePlaceId(accommodationId);

  let placeId = await findHotelGooglePlaceId(accommodationId, name, lat, lng);
  if (!placeId) return null;

  let raw = await fetchPlaceReviews(placeId);
  if (raw === 'not_found') {
    // Obsolete ID (closed, moved or merged) — search once more for the current one.
    placeId = await searchHotelPlaceId(name, lat, lng);
    raw = placeId ? await fetchPlaceReviews(placeId) : 'not_found';
    if (raw === 'not_found') {
      await writeHotelPlaceId(key, null);
      return null;
    }
    await writeHotelPlaceId(key, placeId);
  }

  const loc = raw.location as { latitude: number; longitude: number } | undefined;
  if (!loc || metersBetween(lat, lng, loc.latitude, loc.longitude) > MAX_MATCH_METERS) {
    await writeHotelPlaceId(key, null);
    return null;
  }
  if (raw.movedPlaceId) await writeHotelPlaceId(key, raw.movedPlaceId as string);

  return normalizeReviews(raw);
}

// ─── Nearby places (trip planner results panel) ──────────────────────────────

export type NearbyCategory = 'attractions' | 'food' | 'nightlife' | 'shopping' | 'hotels';

/** Google place types behind each results-panel chip (Table A, Nearby Search New). */
export const NEARBY_CATEGORY_TYPES: Record<NearbyCategory, string[]> = {
  attractions: ['tourist_attraction', 'museum', 'art_gallery', 'park', 'historical_landmark'],
  food:        ['restaurant', 'cafe', 'bakery'],
  nightlife:   ['bar', 'night_club'],
  shopping:    ['shopping_mall', 'store', 'market'],
  // Where to stay — no prices (no hotel price source); travellers enter what they paid on the stop
  hotels:      ['lodging'],
};

export interface NearbyPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  /** Human type label, e.g. "Art museum". */
  kind: string | null;
  /** `/api/place-photo?ref=…` proxy URL — the API key never reaches the client. */
  photoUrl: string | null;
}

/**
 * Places within `radiusM` of a point, by category (Nearby Search (New), Pro field
 * mask — no rating/review fields, which bill at the Enterprise tier). Deliberately
 * NOT cached in Redis: Google's terms only allow storing place IDs, and results
 * carry names/addresses/photos. The client caches the response for the session.
 */
export async function getNearbyPlaces(
  lat: number,
  lng: number,
  radiusM: number,
  category: NearbyCategory,
): Promise<NearbyPlace[]> {
  if (!GMAPS_KEY) throw new Error('GOOGLE_MAPS_API_KEY is not set');

  const res = await fetch(`${PLACES_V1}/places:searchNearby`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GMAPS_KEY,
      'X-Goog-FieldMask':
        'places.id,places.displayName,places.formattedAddress,places.location,places.primaryTypeDisplayName,places.photos',
    },
    body: JSON.stringify({
      includedTypes: NEARBY_CATEGORY_TYPES[category],
      maxResultCount: 20,
      rankPreference: 'POPULARITY',
      languageCode: 'en',
      locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: radiusM } },
    }),
  });
  if (!res.ok) throw new Error(`Nearby search failed: ${res.status}`);

  const data = (await res.json()) as {
    places?: Array<{
      id: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      location?: { latitude: number; longitude: number };
      primaryTypeDisplayName?: { text?: string };
      photos?: Array<{ name?: string }>;
    }>;
  };

  return (data.places ?? [])
    .filter((p) => p.location && p.displayName?.text)
    .map((p) => {
      const ref = p.photos?.[0]?.name;
      return {
        id: p.id,
        name: p.displayName!.text!,
        address: p.formattedAddress ?? '',
        lat: p.location!.latitude,
        lng: p.location!.longitude,
        kind: p.primaryTypeDisplayName?.text ?? null,
        photoUrl: ref ? `/api/place-photo?ref=${encodeURIComponent(ref)}` : null,
      };
    });
}

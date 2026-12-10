import { createHash } from 'crypto';
import { redis } from './redis';
import { isEnabled } from './feature-flags';
import { CACHE, cacheKeys } from './cache-config';
import type { TravelMode, TravelTime } from './travelTime';

/**
 * Google Routes API (computeRoutes) — travel time between two itinerary stops by
 * walking, driving or public transit. (The Places API (New) has no directions; this
 * is a separate Google API on the same GOOGLE_MAPS_API_KEY.) Gated by
 * `integration:google-routes` at the call site (the places router). Cached an hour
 * under `integration:redis:places`.
 *
 * Returns null when Google is reached and cannot route the pair (e.g. no transit
 * service). Throws on unavailability (missing key or non-OK HTTP).
 */
const GMAPS_KEY = process.env.GOOGLE_MAPS_API_KEY;
const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';

type Coord = [number, number]; // [lng, lat]

const TRAVEL_MODE: Record<TravelMode, string> = { driving: 'DRIVE', walking: 'WALK', transit: 'TRANSIT' };

export function travelTimeCacheKey(from: Coord, to: Coord, mode: TravelMode): string {
  const pt = ([lng, lat]: Coord) => `${lng.toFixed(5)},${lat.toFixed(5)}`;
  return cacheKeys.travelTime(createHash('sha256').update(`${mode}|${pt(from)}|${pt(to)}`).digest('hex'));
}

const waypoint = ([lng, lat]: Coord) => ({ location: { latLng: { latitude: lat, longitude: lng } } });

export async function getTravelTime(from: Coord, to: Coord, mode: TravelMode = 'driving'): Promise<TravelTime | null> {
  if (!GMAPS_KEY) throw new Error('Google Routes is not configured (GOOGLE_MAPS_API_KEY missing)');
  const cacheKey = travelTimeCacheKey(from, to, mode);

  if (isEnabled('integration:redis:places')) {
    try {
      const cached = await redis.get<TravelTime>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[routes] Redis read failed, falling through to Google:', err);
    }
  }

  const res = await fetch(ROUTES_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GMAPS_KEY,
      'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters',
    },
    body: JSON.stringify({ origin: waypoint(from), destination: waypoint(to), travelMode: TRAVEL_MODE[mode] }),
  });
  if (!res.ok) {
    console.error('[routes] Google Routes failed', { status: res.status });
    throw new Error(`Google Routes failed: ${res.status}`);
  }
  const top = ((await res.json()) as { routes?: { duration?: string; distanceMeters?: number }[] }).routes?.[0];
  if (!top?.duration) return null;

  const result: TravelTime = { duration: parseInt(top.duration, 10), distance: top.distanceMeters ?? 0 }; // "1234s"

  if (isEnabled('integration:redis:places')) {
    try {
      await redis.set(cacheKey, result, { ex: CACHE.travelTime.ttl });
    } catch {
      // Redis unavailable — still return the result
    }
  }
  return result;
}

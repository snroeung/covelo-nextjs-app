import { createHash } from 'crypto';
import { redis } from './redis';
import { isEnabled } from './feature-flags';
import { CACHE, cacheKeys } from './cache-config';

/**
 * Mapbox Directions — a road-following route through an ordered set of stops, used
 * to draw a day's itinerary on the trip map. Gated by `integration:mapbox` at the
 * call site (the places router). Cached in Redis for a day (a fixed ordered coord
 * set maps to a stable route), reusing the places Redis kill switch
 * (`integration:redis:places`).
 *
 * Returns a GeoJSON LineString (plus distance/duration in metres/seconds), or null
 * when Mapbox is reached and cannot route the stops. Throws on unavailability
 * (missing key or non-OK HTTP) so the caller can tell that apart from "no route".
 */
const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_API_KEY ?? '';
const MAPBOX_DIRECTIONS = 'https://api.mapbox.com/directions/v5/mapbox';

export type DirectionsProfile = 'driving' | 'walking' | 'cycling';

export interface RouteResult {
  geometry: { type: 'LineString'; coordinates: [number, number][] };
  distance: number; // metres
  duration: number; // seconds
}

export function directionsCacheKey(coordinates: [number, number][], profile: DirectionsProfile): string {
  const raw = `${profile}|${coordinates.map(([lng, lat]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(';')}`;
  return cacheKeys.directions(createHash('sha256').update(raw).digest('hex'));
}

export async function getDirections(
  coordinates: [number, number][],
  profile: DirectionsProfile = 'driving',
): Promise<RouteResult | null> {
  if (coordinates.length < 2) return null;
  if (!MAPBOX_TOKEN) throw new Error('Mapbox directions are not configured (NEXT_PUBLIC_MAPBOX_API_KEY missing)');

  const cacheKey = directionsCacheKey(coordinates, profile);

  if (isEnabled('integration:redis:places')) {
    try {
      const cached = await redis.get<RouteResult>(cacheKey);
      if (cached) return cached;
    } catch (err) {
      console.warn('[directions] Redis read failed, falling through to Mapbox:', err);
    }
  }

  const path = coordinates.map(([lng, lat]) => `${lng},${lat}`).join(';');
  const url =
    `${MAPBOX_DIRECTIONS}/${profile}/${path}` +
    `?access_token=${MAPBOX_TOKEN}&geometries=geojson&overview=full`;

  const res = await fetch(url);
  if (!res.ok) {
    console.error('[directions] Mapbox directions failed', { status: res.status });
    throw new Error(`Mapbox directions failed: ${res.status}`);
  }

  const data = (await res.json()) as {
    routes?: { geometry: { type: 'LineString'; coordinates: [number, number][] }; distance: number; duration: number }[];
  };
  const top = data.routes?.[0];
  if (!top?.geometry) return null; // reached Mapbox, no route — a genuine no-route

  const result: RouteResult = {
    geometry: top.geometry,
    distance: top.distance,
    duration: top.duration,
  };

  if (isEnabled('integration:redis:places')) {
    try {
      await redis.set(cacheKey, result, { ex: CACHE.directions.ttl });
    } catch {
      // Redis unavailable — still return the result
    }
  }

  return result;
}

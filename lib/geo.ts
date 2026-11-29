// ─── Geo helpers ──────────────────────────────────────────────────────────────
// Small, dependency-free geometry used by the trip map. Kept out of GeoMap.tsx so
// it is unit-testable without Mapbox.

/** Default radius (metres) for a freshly saved trip pin's search area. */
export const DEFAULT_PIN_RADIUS = 2000;
/** Clamp bounds for the saved-pin radius control (metres). */
export const MIN_PIN_RADIUS = 500;
export const MAX_PIN_RADIUS = 10000;

export type LngLat = [number, number];

export interface GeoJSONPolygon {
  type: 'Polygon';
  coordinates: LngLat[][];
}

export interface GeoJSONFeature<G> {
  type: 'Feature';
  properties: Record<string, unknown>;
  geometry: G;
}

/**
 * Approximate a geographic circle as a closed GeoJSON polygon.
 * `center` is [lng, lat]; `radiusMeters` is the circle radius; `steps` is the
 * number of vertices (the ring repeats the first point to close, so the ring has
 * `steps + 1` coordinates). Uses an equirectangular offset — accurate enough for
 * the small (≤10 km) search radii drawn on the map.
 */
export function circlePolygon(
  center: LngLat,
  radiusMeters: number,
  steps = 64,
): GeoJSONFeature<GeoJSONPolygon> {
  const [lng, lat] = center;
  const earth = 6_378_137; // metres, WGS84 equatorial radius
  const latR = (radiusMeters / earth) * (180 / Math.PI);
  const lngR = latR / Math.cos((lat * Math.PI) / 180);

  const ring: LngLat[] = [];
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    ring.push([lng + lngR * Math.cos(theta), lat + latR * Math.sin(theta)]);
  }
  ring.push(ring[0]); // close the ring

  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [ring] },
  };
}

/** Clamp a radius to the allowed saved-pin bounds. */
export function clampPinRadius(radiusMeters: number): number {
  return Math.min(MAX_PIN_RADIUS, Math.max(MIN_PIN_RADIUS, Math.round(radiusMeters)));
}

/** Great-circle distance between two [lng, lat] points, in kilometres. */
export function haversineKm(a: LngLat, b: LngLat): number {
  const R = 6371; // km
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

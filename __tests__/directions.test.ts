import { vi, beforeEach, describe, it, expect, type Mock } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from './mocks/server';

vi.mock('@/lib/redis', () => ({
  redis: { get: vi.fn(), set: vi.fn() },
}));

vi.mock('@/lib/feature-flags', () => ({
  isEnabled: vi.fn(),
}));

import { redis } from '@/lib/redis';
import { isEnabled } from '@/lib/feature-flags';
import { getDirections, directionsCacheKey } from '@/lib/directions';

const DIRECTIONS_URL = 'https://api.mapbox.com/directions/v5/mapbox/:profile/*';

const COORDS: [number, number][] = [
  [2.3488, 48.8534],
  [2.2945, 48.8584],
  [2.3376, 48.8606],
];

const ROUTE = {
  geometry: { type: 'LineString', coordinates: COORDS },
  distance: 4200,
  duration: 900,
};

function mockDirections(routes: unknown[], onCall?: () => void) {
  server.use(
    http.get(DIRECTIONS_URL, () => {
      onCall?.();
      return HttpResponse.json({ routes });
    }),
  );
}

describe('getDirections', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (isEnabled as Mock).mockReturnValue(true);
    (redis.get as Mock).mockResolvedValue(null);
    (redis.set as Mock).mockResolvedValue('OK');
  });

  it('returns the top route geometry + distance/duration on a cache miss', async () => {
    mockDirections([ROUTE]);
    const result = await getDirections(COORDS, 'driving');
    expect(result).toEqual({ geometry: ROUTE.geometry, distance: 4200, duration: 900 });
  });

  it('returns null without calling Mapbox for fewer than 2 coordinates', async () => {
    let called = false;
    mockDirections([ROUTE], () => { called = true; });
    expect(await getDirections([[2.3488, 48.8534]], 'driving')).toBeNull();
    expect(called).toBe(false);
  });

  it('returns null when Mapbox cannot route the stops', async () => {
    mockDirections([]);
    expect(await getDirections(COORDS, 'driving')).toBeNull();
  });

  it('serves a cached route without calling Mapbox', async () => {
    (redis.get as Mock).mockResolvedValue(ROUTE);
    let called = false;
    mockDirections([ROUTE], () => { called = true; });
    expect(await getDirections(COORDS, 'driving')).toEqual(ROUTE);
    expect(called).toBe(false);
  });

  it('writes the route to Redis on a cache miss, keyed by coords + profile', async () => {
    mockDirections([ROUTE]);
    await getDirections(COORDS, 'driving');
    expect(redis.set as Mock).toHaveBeenCalledWith(
      directionsCacheKey(COORDS, 'driving'),
      { geometry: ROUTE.geometry, distance: 4200, duration: 900 },
      expect.objectContaining({ ex: expect.any(Number) }),
    );
  });

  it('skips Redis entirely when the places cache flag is off', async () => {
    (isEnabled as Mock).mockReturnValue(false);
    mockDirections([ROUTE]);
    await getDirections(COORDS, 'driving');
    expect(redis.get as Mock).not.toHaveBeenCalled();
    expect(redis.set as Mock).not.toHaveBeenCalled();
  });

  it('throws (not a no-route) when Mapbox responds with an error status', async () => {
    server.use(http.get(DIRECTIONS_URL, () => new HttpResponse(null, { status: 422 })));
    await expect(getDirections(COORDS, 'driving')).rejects.toThrow(/422/);
  });

  it('keys different profiles separately', () => {
    expect(directionsCacheKey(COORDS, 'driving')).not.toBe(directionsCacheKey(COORDS, 'walking'));
  });
});

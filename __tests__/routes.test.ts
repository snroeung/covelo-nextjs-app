import { vi, beforeEach, describe, it, expect, type Mock } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from './mocks/server';

vi.mock('@/lib/redis', () => ({ redis: { get: vi.fn(), set: vi.fn() } }));
vi.mock('@/lib/feature-flags', () => ({ isEnabled: vi.fn() }));

import { redis } from '@/lib/redis';
import { isEnabled } from '@/lib/feature-flags';
import { getTravelTime, travelTimeCacheKey } from '@/lib/routes';
import { formatDuration } from '@/lib/travelTime';

const URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const A: [number, number] = [2.3376, 48.8606];
const B: [number, number] = [2.2945, 48.8584];

function mockRoutes(routes: unknown[], onCall?: (b: { travelMode: string }) => void) {
  server.use(http.post(URL, async ({ request }) => {
    onCall?.((await request.json()) as { travelMode: string });
    return HttpResponse.json({ routes });
  }));
}

describe('getTravelTime', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (isEnabled as Mock).mockReturnValue(true);
    (redis.get as Mock).mockResolvedValue(null);
    (redis.set as Mock).mockResolvedValue('OK');
  });

  it('parses duration ("720s") and distance', async () => {
    mockRoutes([{ duration: '720s', distanceMeters: 3400 }]);
    expect(await getTravelTime(A, B, 'driving')).toEqual({ duration: 720, distance: 3400 });
  });

  it.each([['driving', 'DRIVE'], ['walking', 'WALK'], ['transit', 'TRANSIT']] as const)('maps %s to %s', async (mode, expected) => {
    const calls: { travelMode: string }[] = [];
    mockRoutes([{ duration: '60s' }], (b) => calls.push(b));
    await getTravelTime(A, B, mode);
    expect(calls[0].travelMode).toBe(expected);
  });

  it('returns null when Google cannot route the pair', async () => {
    mockRoutes([]);
    expect(await getTravelTime(A, B, 'transit')).toBeNull();
  });

  it('serves a cached result without calling Google', async () => {
    (redis.get as Mock).mockResolvedValue({ duration: 5, distance: 6 });
    let called = false;
    mockRoutes([{ duration: '60s' }], () => { called = true; });
    expect(await getTravelTime(A, B)).toEqual({ duration: 5, distance: 6 });
    expect(called).toBe(false);
  });

  it('writes to Redis keyed by pair + mode, and skips Redis when the flag is off', async () => {
    mockRoutes([{ duration: '60s', distanceMeters: 10 }]);
    await getTravelTime(A, B, 'walking');
    expect(redis.set as Mock).toHaveBeenCalledWith(
      travelTimeCacheKey(A, B, 'walking'), { duration: 60, distance: 10 }, expect.objectContaining({ ex: expect.any(Number) }),
    );
    vi.clearAllMocks();
    (isEnabled as Mock).mockReturnValue(false);
    await getTravelTime(A, B);
    expect(redis.get as Mock).not.toHaveBeenCalled();
    expect(redis.set as Mock).not.toHaveBeenCalled();
  });

  it('throws on an error status rather than reporting no route', async () => {
    server.use(http.post(URL, () => new HttpResponse(null, { status: 403 })));
    await expect(getTravelTime(A, B)).rejects.toThrow(/403/);
  });

  it('keys modes and direction separately', () => {
    expect(travelTimeCacheKey(A, B, 'driving')).not.toBe(travelTimeCacheKey(A, B, 'walking'));
    expect(travelTimeCacheKey(A, B, 'driving')).not.toBe(travelTimeCacheKey(B, A, 'driving'));
  });
});

describe('formatDuration', () => {
  it('formats minutes and hours', () => {
    expect(formatDuration(20)).toBe('1 min');
    expect(formatDuration(720)).toBe('12 min');
    expect(formatDuration(3900)).toBe('1 h 05 min');
  });
});

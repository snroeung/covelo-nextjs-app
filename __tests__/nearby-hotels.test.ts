import { describe, expect, it, vi, afterEach } from 'vitest';

vi.mock('@/lib/feature-flags', () => ({ isEnabled: () => true }));

import { NEARBY_CATEGORY_TYPES, getNearbyPlaces } from '@/lib/places';

describe('trip planner Places panel — Hotels category', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('maps the hotels chip to Google lodging', () => {
    expect(NEARBY_CATEGORY_TYPES.hotels).toEqual(['lodging']);
  });

  it('asks Nearby Search for lodging only', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ places: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await getNearbyPlaces(39.95, -75.16, 5000, 'hotels');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.includedTypes).toEqual(['lodging']);
  });
});

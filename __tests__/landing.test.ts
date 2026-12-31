import { describe, expect, it, vi } from 'vitest';

const flags = vi.hoisted(() => ({ search: false }));
vi.mock('@/lib/feature-flags', () => ({ isEnabled: (f: string) => (f === 'ui:search' ? flags.search : true) }));

import { signedInHome } from '@/lib/landing';

describe('signedInHome()', () => {
  it('sends signed-in visitors to Discover while search is off', () => {
    flags.search = false;
    expect(signedInHome()).toBe('/discover');
  });

  it('sends them to the search hub when search is on', () => {
    flags.search = true;
    expect(signedInHome()).toBe('/search');
  });
});

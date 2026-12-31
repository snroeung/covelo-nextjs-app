import { describe, expect, it } from 'vitest';
import { DISCOVER_SECTIONS, discoverSection } from '@/lib/discover/sections';

describe('discoverSection()', () => {
  it.each([
    ['/discover', 'home'], ['/offers', 'deals'], ['/discover/board', 'board'], ['/discover/board/abc', 'board'], ['/cards', 'cards'],
  ])('%s is %s', (path, key) => expect(discoverSection(path)?.key).toBe(key));

  it.each(['/', '/trip-planner', '/you', '/cardsharp', '/admin'])('%s is outside Discover', (path) =>
    expect(discoverSection(path)).toBeNull());

  it('menu order is Deals, The board, Cards after home', () => {
    expect(DISCOVER_SECTIONS.map((s) => s.label)).toEqual(['Discover home', 'Deals', 'The board', 'Cards']);
  });
});

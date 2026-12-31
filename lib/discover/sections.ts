import { isEnabled } from '@/lib/feature-flags';

export type DiscoverSectionKey = 'home' | 'deals' | 'board' | 'cards';

export interface DiscoverSection {
  key: DiscoverSectionKey;
  /** Menu label */
  label: string;
  /** Badge next to "Discover" in the desktop nav */
  badge: string;
  /** Label of the phone menu button while in this section */
  current: string;
  description: string;
  href: string;
  enabled: boolean;
}

/** Discover and the pages in its menu, in menu order. One list for the desktop and phone menus. */
export const DISCOVER_SECTIONS: DiscoverSection[] = [
  { key: 'home',  label: 'Discover home', badge: 'Home',  current: 'Discover',  description: '',                                      href: '/discover',       enabled: isEnabled('ui:discover') },
  { key: 'deals', label: 'Deals',         badge: 'Deals', current: 'Deals',     description: 'Every active offer, filterable by card', href: '/offers',         enabled: isEnabled('ui:discover') },
  { key: 'board', label: 'The board',     badge: 'Board', current: 'The board', description: 'Community offers and tips',              href: '/discover/board', enabled: isEnabled('ui:board') },
  { key: 'cards', label: 'Cards',         badge: 'Cards', current: 'Cards',     description: 'Facts and tips for each card',           href: '/cards',          enabled: isEnabled('ui:cards') },
];

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** Which Discover section a path belongs to, or null outside Discover. */
export function discoverSection(pathname: string): DiscoverSection | null {
  // Longest match first: the board lives under /discover
  const hit = [...DISCOVER_SECTIONS].sort((a, b) => b.href.length - a.href.length).find((s) => under(pathname, s.href));
  return hit ?? null;
}

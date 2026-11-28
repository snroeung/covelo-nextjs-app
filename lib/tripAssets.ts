// SINGLE SOURCE OF TRUTH for trip-planner UI assets. Never import from
// @/assets/trip/* anywhere else — asset renames/format migrations must only
// touch this file (mirrors the lib/cardImages.ts pattern).
import type { StaticImageData } from 'next/image';

import addedCheck from '@/assets/trip/added-check.svg';

export const TRIP_ASSETS = {
  // Lime "added to trip" badge, flown toward the Things-to-Do list on add.
  addedCheck,
} satisfies Record<string, StaticImageData>;

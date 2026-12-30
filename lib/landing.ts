import { isEnabled } from '@/lib/feature-flags';

/**
 * Where a signed-in visitor lands (after sign-in, onboarding, or opening `/`). Price search is off
 * while no price source is connected, so this falls back to Discover; pointing at a gated route
 * would bounce through the proxy back to `/` and loop.
 */
export function signedInHome(): string {
  if (isEnabled('ui:search')) return '/search';
  return '/discover';
}

// Geometry of the phone card stack. Swiping up is plain page scroll: each card is
// `position: sticky` a strip lower than the one before, so the cards tuck in at the top.
// Pulling down while the page is already at the top spreads them (hooks/usePullToFan).

/** Visible strip of each card at rest. */
export const PEEK_PX = 60;
/** Visible strip once a card has tucked in. */
export const TUCKED_PEEK_PX = 14;
/** Gap between the viewport top and the first tucked card. */
export const TUCKED_TOP_PX = 8;
/** Extra strip per card when fully fanned. */
export const FAN_STEP_PX = 36;
/** Finger travel for a full fan. */
const FULL_PULL_PX = 160;

export function stickyTop(index: number): number {
  return TUCKED_TOP_PX + index * TUCKED_PEEK_PX;
}

/** 0 (at rest) to 1 (fully fanned) for a downward pull of `dy` px, easing off toward the end. */
export function fanProgress(dy: number): number {
  if (dy <= 0) return 0;
  const t = Math.min(dy / FULL_PULL_PX, 1);
  return 1 - (1 - t) ** 2;
}

/** A drag fans the stack only from the very top of the page, and only when it is mostly downward. */
export function isPullDown(scrollY: number, dx: number, dy: number): boolean {
  return scrollY <= 0 && dy > 0 && dy > Math.abs(dx);
}

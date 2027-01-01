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

/** Less travel than this is a tap with an unsteady finger, not a drag. */
const DRAG_START_PX = 6;

/** A drag fans the stack only from the very top of the page, and only when it is mostly downward. */
export function isPullDown(scrollY: number, dx: number, dy: number): boolean {
  return scrollY <= 0 && dy >= DRAG_START_PX && dy > Math.abs(dx);
}

// ─── Opening a card ──────────────────────────────────────────────────────────

/** Where a card sat in the stack when it was tapped, in viewport pixels. */
export interface CardSlot {
  left: number;
  top: number;
  width: number;
  height: number;
  /** How much of it showed above the next card */
  strip: number;
}

/** Transform that draws the opened card (at `target`) back over its slot in the stack. */
export function slotTransform(slot: CardSlot, target: { left: number; top: number; width: number }): string {
  const scale = target.width > 0 ? slot.width / target.width : 1;
  return `translate(${slot.left - target.left}px, ${slot.top - target.top}px) scale(${scale})`;
}

/** Clip that hides the part of the card its neighbour covered. `scale` is slot width / card width. */
export function slotClip(slot: CardSlot, targetWidth: number): string {
  const scale = targetWidth > 0 ? slot.width / targetWidth : 1;
  return `inset(0px 0px ${Math.max(slot.height - slot.strip, 0) / scale}px 0px round 14px)`;
}

/** A downward swipe on the open card this long puts it back. */
export function shouldDismiss(dy: number): boolean {
  return dy > 110;
}

/** Desktop: the picked card has reached the right-hand side, so its back can turn out. */
export const DESKTOP_LAND_MS = 520;

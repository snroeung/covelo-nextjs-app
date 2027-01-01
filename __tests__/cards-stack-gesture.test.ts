import { describe, expect, it } from 'vitest';
import { shouldDismiss, slotClip, slotTransform } from '@/lib/cards/stackGesture';

const slot = { left: 16, top: 400, width: 200, height: 126, strip: 60 };

describe('opening a card from the stack', () => {
  it('starts drawn over its slot', () => {
    expect(slotTransform(slot, { left: 16, top: 140, width: 400 })).toBe('translate(0px, 260px) scale(0.5)');
    expect(slotTransform(slot, { left: 0, top: 0, width: 0 })).toBe('translate(16px, 400px) scale(1)');
  });

  it('starts showing only the strip its neighbour left visible', () => {
    expect(slotClip(slot, 200)).toBe('inset(0px 0px 66px 0px round 14px)');
    // The clip is in the card's own pixels, before scaling
    expect(slotClip(slot, 400)).toBe('inset(0px 0px 132px 0px round 14px)');
    expect(slotClip({ ...slot, strip: 126 }, 200)).toBe('inset(0px 0px 0px 0px round 14px)');
  });

  it('goes back only on a deliberate swipe down', () => {
    expect(shouldDismiss(60)).toBe(false);
    expect(shouldDismiss(-200)).toBe(false);
    expect(shouldDismiss(140)).toBe(true);
  });
});

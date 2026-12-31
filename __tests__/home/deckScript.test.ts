import { afterEach, describe, it, expect, vi } from 'vitest';
import { fitRegion, clampTranslate, ptsForCpp } from '@/components/home/Deck/useDeckScript';
import {
  MOBILE_HOME, DESKTOP_WINDOW, MOBILE_WINDOW,
  CPP_BASE, CPP_BONUS, PTS_BASE, PTS_BONUS, type StepId,
} from '@/components/home/Deck/steps';

describe('fitRegion', () => {
  it('full-screen region on the desktop window is zoom 1, centered', () => {
    expect(fitRegion([0, 0, 1100, 600], 1.45, DESKTOP_WINDOW)).toEqual([1, 550, 300]);
  });

  it('caps zoom at max for a small region', () => {
    const [z, cx, cy] = fitRegion([600, 165, 450, 140], 1.45, DESKTOP_WINDOW);
    expect(z).toBe(1.45); // min(1.45, 1100/450, 600/140) = 1.45
    expect(cx).toBe(825);
    expect(cy).toBe(235);
  });

  it('chooses the limiting axis when a region is wide and short', () => {
    // 1100/550 = 2, 600/100 = 6 → limited to 2, under the 1.45 cap? no: min(1.45,2,6)=1.45
    const [z] = fitRegion([0, 250, 550, 100], 1.45, DESKTOP_WINDOW);
    expect(z).toBe(1.45);
    // raise the cap so the width axis actually binds
    const [z2] = fitRegion([0, 250, 550, 100], 3, DESKTOP_WINDOW);
    expect(z2).toBe(2);
  });

  it('uses the mobile window dimensions', () => {
    const [z, cx, cy] = fitRegion(MOBILE_HOME.s1, 1.45, MOBILE_WINDOW);
    // s1 = [30,20,620,560]; min(1.45, 620/620=1, 700/560≈1.25) = 1
    expect(z).toBe(1);
    expect(cx).toBe(340);
    expect(cy).toBe(300);
  });
});

describe('clampTranslate', () => {
  it('letterbox-centers content smaller than the window (zoom 1)', () => {
    const { tx, ty, z } = clampTranslate([1, 550, 300], DESKTOP_WINDOW);
    expect(z).toBe(1);
    expect(tx).toBe(0);
    expect(ty).toBe(0);
  });

  it('keeps a zoomed region within the window bounds (never reveals edges)', () => {
    const win = DESKTOP_WINDOW;
    const cam = fitRegion([600, 165, 450, 140], 1.45, win);
    const { tx, ty, z } = clampTranslate(cam, win);
    // translate must stay within [win - content*z, 0]
    expect(tx).toBeLessThanOrEqual(0);
    expect(tx).toBeGreaterThanOrEqual(win.w - 1100 * z);
    expect(ty).toBeLessThanOrEqual(0);
    expect(ty).toBeGreaterThanOrEqual(win.h - 600 * z);
  });
});

describe('ptsForCpp (bonus-math count-up endpoints)', () => {
  it('maps the base cpp to the base points', () => {
    expect(ptsForCpp(CPP_BASE)).toBe(PTS_BASE);
  });
  it('maps the bonus cpp to the bonus points', () => {
    expect(ptsForCpp(CPP_BONUS)).toBe(PTS_BONUS);
  });
  it('clamps below the base and above the bonus', () => {
    expect(ptsForCpp(0)).toBe(PTS_BASE);
    expect(ptsForCpp(5)).toBe(PTS_BONUS);
  });
  it('is monotonic decreasing between the endpoints', () => {
    expect(ptsForCpp(1.95)).toBeLessThan(PTS_BASE);
    expect(ptsForCpp(1.95)).toBeGreaterThan(PTS_BONUS);
  });
});

// CHAPTERS is filtered on ui:search when steps.ts loads, so each case loads it fresh with
// the flag set, rather than depending on the flag's current setting.
async function loadDeck(searchOn: boolean) {
  vi.resetModules();
  vi.doMock('@/lib/feature-flags', async (importOriginal) => {
    const real = await importOriginal<typeof import('@/lib/feature-flags')>();
    return { ...real, isEnabled: (flag: Parameters<typeof real.isEnabled>[0]) => (flag === 'ui:search' ? searchOn : real.isEnabled(flag)) };
  });
  const steps = await import('@/components/home/Deck/steps');
  const deck = await import('@/components/home/Deck/useDeckScript');
  return { CHAPTERS: steps.CHAPTERS, MOBILE_HOME: steps.MOBILE_HOME, stepRef: deck.stepRef };
}

describe('chapters / steps data', () => {
  afterEach(() => {
    vi.doUnmock('@/lib/feature-flags');
    vi.resetModules();
  });

  describe('with price search off', () => {
    it('has the board and trip planner chapters, 4 / 1 steps', async () => {
      const { CHAPTERS } = await loadDeck(false);
      expect(CHAPTERS.map((c) => c.steps.length)).toEqual([4, 1]);
      expect(CHAPTERS.map((c) => c.name)).not.toContain('Search & compare');
      expect(CHAPTERS.flatMap((c) => c.steps.map((s) => s.id)).some((id) => id.startsWith('s'))).toBe(false);
    });

    it('stepRef starts on the board', async () => {
      const { stepRef } = await loadDeck(false);
      expect(stepRef(0, 0)).toBe('b1');
      expect(stepRef(0, 3)).toBe('b4');
      expect(stepRef(1, 0)).toBe('t1');
    });
  });

  describe('with price search on', () => {
    it('has the search, board and trip planner chapters, 6 / 4 / 1 steps', async () => {
      const { CHAPTERS } = await loadDeck(true);
      expect(CHAPTERS.map((c) => c.steps.length)).toEqual([6, 4, 1]);
      expect(CHAPTERS[0].name).toBe('Search & compare');
    });

    it('stepRef starts on search', async () => {
      const { stepRef } = await loadDeck(true);
      expect(stepRef(0, 0)).toBe('s1');
      expect(stepRef(1, 0)).toBe('b1');
      expect(stepRef(2, 0)).toBe('t1');
    });
  });

  it.each([false, true])('every step id has a mobile home region and a positive duration (search %s)', async (on) => {
    const { CHAPTERS, MOBILE_HOME } = await loadDeck(on);
    for (const c of CHAPTERS) {
      for (const st of c.steps) {
        expect(MOBILE_HOME[st.id as StepId]).toBeDefined();
        expect(st.dur).toBeGreaterThan(0);
      }
    }
  });
});

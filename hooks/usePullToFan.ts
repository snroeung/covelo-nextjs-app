'use client';

import { useEffect, type RefObject } from 'react';
import { fanProgress, isPullDown } from '@/lib/cards/stackGesture';

/**
 * Pulling down at the top of the page fans the card stack out; letting go drops it back.
 * Writes `--fan` (0–1) straight onto the element, so a drag never re-renders React.
 */
export function usePullToFan(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let start: { x: number; y: number } | null = null;
    let fanning = false;

    function release() {
      start = null;
      if (!fanning) return;
      fanning = false;
      el!.classList.remove('is-pulling');
      el!.style.setProperty('--fan', '0');
    }
    function onStart(e: TouchEvent) {
      if (e.touches.length !== 1) { release(); return; }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    function onMove(e: TouchEvent) {
      if (!start) return;
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (!fanning) {
        if (!isPullDown(window.scrollY, dx, dy)) return;
        // Browser already took this drag as a scroll
        if (!e.cancelable) return;
        fanning = true;
        el!.classList.add('is-pulling');
      }
      // Keeps the browser's own pull-to-refresh from running at the same time
      if (e.cancelable) e.preventDefault();
      el!.style.setProperty('--fan', fanProgress(dy).toFixed(3));
    }

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', release);
    el.addEventListener('touchcancel', release);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', release);
      el.removeEventListener('touchcancel', release);
    };
  }, [ref, enabled]);
}

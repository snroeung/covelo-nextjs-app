'use client';

import { useEffect, type RefObject } from 'react';
import { isPullDown, shouldDismiss } from '@/lib/cards/stackGesture';

/**
 * Swiping a sheet down from the top of its content drags it along; past the threshold it is
 * dismissed, short of it the sheet settles back. Touches inside `data-no-swipe` are left alone. Moves the element directly, no re-renders.
 */
export function useSwipeDismiss(
  sheetRef: RefObject<HTMLElement | null>,
  scrollerRef: RefObject<HTMLElement | null>,
  onDismiss: () => void,
) {
  useEffect(() => {
    const sheet = sheetRef.current;
    const scroller = scrollerRef.current;
    if (!sheet || !scroller) return;
    let start: { x: number; y: number } | null = null;
    let dy = 0;
    let dragging = false;

    function settle() {
      sheet!.style.transition = '';
      sheet!.style.transform = '';
    }
    function onStart(e: TouchEvent) {
      const own = e.touches.length === 1 && !(e.target as Element).closest('[data-no-swipe]');
      start = own ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      if (!start && dragging) { dragging = false; settle(); }
    }
    function onMove(e: TouchEvent) {
      if (!start) return;
      dy = e.touches[0].clientY - start.y;
      if (!dragging) {
        if (!e.cancelable || !isPullDown(scroller!.scrollTop, e.touches[0].clientX - start.x, dy)) return;
        dragging = true;
        sheet!.style.transition = 'none';
      }
      if (e.cancelable) e.preventDefault();
      sheet!.style.transform = `translateY(${Math.max(dy, 0)}px)`;
    }
    function onEnd() {
      start = null;
      if (!dragging) return;
      dragging = false;
      // Dismissing keeps the dragged position: the card flies home from under the finger
      if (shouldDismiss(dy)) onDismiss();
      else settle();
    }
    function onCancel() {
      start = null;
      if (dragging) { dragging = false; settle(); }
    }

    sheet.addEventListener('touchstart', onStart, { passive: true });
    sheet.addEventListener('touchmove', onMove, { passive: false });
    sheet.addEventListener('touchend', onEnd);
    sheet.addEventListener('touchcancel', onCancel);
    return () => {
      sheet.removeEventListener('touchstart', onStart);
      sheet.removeEventListener('touchmove', onMove);
      sheet.removeEventListener('touchend', onEnd);
      sheet.removeEventListener('touchcancel', onCancel);
    };
  }, [sheetRef, scrollerRef, onDismiss]);
}

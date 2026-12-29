/** The seat map's size: fitted to the screen width, then zoomed with buttons or a pinch. */
import { useEffect, useRef, useState, type RefObject } from 'react';

import { clampSeatSize } from './seatGrid';

/** The element's content width, followed as it changes; null until measured. */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || !('ResizeObserver' in window)) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return width;
}

function distance(touches: TouchList): number {
  const a = touches.item(0);
  const b = touches.item(1);
  return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
}

/**
 * Two fingers on the map change the seat size (docs/06 §9). One finger still scrolls the map, and
 * the page itself doesn't zoom while the fingers are on the map.
 */
export function usePinchZoom(
  ref: RefObject<HTMLElement | null>,
  seatSize: number,
  onZoom: (size: number) => void,
): void {
  const size = useRef(seatSize);
  useEffect(() => {
    size.current = seatSize;
  }, [seatSize]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let start: { distance: number; size: number } | null = null;
    const onStart = (event: TouchEvent) => {
      if (event.touches.length === 2)
        start = { distance: distance(event.touches), size: size.current };
    };
    const onMove = (event: TouchEvent) => {
      if (event.touches.length !== 2 || !start || start.distance === 0) return;
      event.preventDefault();
      onZoom(clampSeatSize((start.size * distance(event.touches)) / start.distance));
    };
    const onEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) start = null;
    };
    element.addEventListener('touchstart', onStart, { passive: true });
    element.addEventListener('touchmove', onMove, { passive: false });
    element.addEventListener('touchend', onEnd);
    element.addEventListener('touchcancel', onEnd);
    return () => {
      element.removeEventListener('touchstart', onStart);
      element.removeEventListener('touchmove', onMove);
      element.removeEventListener('touchend', onEnd);
      element.removeEventListener('touchcancel', onEnd);
    };
  }, [ref, onZoom]);
}

import { useEffect, type RefObject } from 'react';

/**
 * Tells the rest of the page about a bar stuck to the bottom of the screen (the seat map's booking
 * bar) for as long as it is shown: its height in `--bottom-bar`, so toasts and the assistant button
 * sit above it, and a `data-bottom-bar` attribute on the root element.
 */
export function useBottomBar(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty('--bottom-bar', `${String(element.offsetHeight)}px`);
    };
    update();
    root.dataset.bottomBar = '';
    const observer = 'ResizeObserver' in window ? new ResizeObserver(update) : undefined;
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      root.style.removeProperty('--bottom-bar');
      delete root.dataset.bottomBar;
    };
  }, [ref]);
}

import { useEffect, type RefObject } from 'react';

/** Raises toasts above a bar stuck to the bottom of the screen, for as long as the bar is shown. */
export function useToastOffset(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty('--toast-offset', `${String(element.offsetHeight)}px`);
    };
    update();
    const observer = 'ResizeObserver' in window ? new ResizeObserver(update) : undefined;
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      root.style.removeProperty('--toast-offset');
    };
  }, [ref]);
}

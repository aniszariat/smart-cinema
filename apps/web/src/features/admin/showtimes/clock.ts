/**
 * The planner's clock: the current minute, for the "now" line and the checks that a new showtime
 * starts in the future. Components read it with `useMinute`, never `Date.now()` during render.
 */
import { useSyncExternalStore } from 'react';

const MINUTE = 60_000;

function subscribe(listener: () => void): () => void {
  const timer = setInterval(listener, MINUTE / 4);
  return () => {
    clearInterval(timer);
  };
}

const read = () => Math.floor(Date.now() / MINUTE) * MINUTE;

/** The current time, rounded down to the minute; the component renders again each new minute. */
export function useMinute(): number {
  return useSyncExternalStore(subscribe, read, read);
}

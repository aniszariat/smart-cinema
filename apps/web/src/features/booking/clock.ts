/**
 * A shared clock for countdowns: one timer for the whole page, running only while a countdown is on
 * screen. Components read the time with `useNow`, never `Date.now()` during render.
 */
import { useSyncExternalStore } from 'react';

const TICK_MS = 250;

let now = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function notify() {
  now = Date.now();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  timer ??= setInterval(notify, TICK_MS);
  // The time may be old since the last countdown: start from the current one.
  notify();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

const read = () => now;

/** The current time, updated 4 times a second while the calling component is mounted. */
export function useNow(): number {
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * The hold countdown (docs/04 §7). The server sends `expiresAt` with its own clock's `serverNow`;
 * the time left is counted from the moment the answer arrived, on this device's clock, so a phone
 * whose clock is wrong still shows the right time.
 */
import type { Checkout } from '@smart-cinema/shared';

/** This device's time (ms) when the hold ends. `receivedAt` is when the answer arrived. */
export function holdDeadline(
  checkout: Pick<Checkout, 'expiresAt' | 'serverNow'>,
  receivedAt: number,
): number {
  return receivedAt + Date.parse(checkout.expiresAt) - Date.parse(checkout.serverNow);
}

/** Whole seconds left, rounded up, never below 0. */
export function secondsLeft(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/** "7:59", "0:05". Digits only, so the same in every language. */
export function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The countdown turns to the warning colour from 2:00 (docs/06 §6). */
export const WARNING_SECONDS = 120;

/** Warnings, in seconds left: "2 minutes left" and "1 minute left" (docs/04 §7). */
export const HOLD_WARNINGS = [120, 60] as const;
export type HoldWarning = (typeof HOLD_WARNINGS)[number];

/**
 * The warning due when the countdown moves from `before` to `after` seconds left, if any. A hold that
 * started below a warning's time never gets that warning (only shortened test holds do).
 */
export function dueWarning(
  startedWith: number,
  before: number,
  after: number,
): HoldWarning | undefined {
  return [...HOLD_WARNINGS].reverse().find((at) => startedWith > at && before > at && after <= at);
}

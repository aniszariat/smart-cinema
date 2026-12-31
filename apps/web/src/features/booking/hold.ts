/**
 * The visitor's hold, as every page sees it: the current checkout and the moment it ends on this
 * device's clock (docs/04 §7).
 */
import type { Checkout } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { createContext, use, useMemo } from 'react';

import { useLocale } from '../../app/language';
import { useNow } from './clock';
import { holdDeadline, secondsLeft } from './countdown';
import { currentCheckoutQuery } from './queries';

export interface Hold {
  checkout: Checkout | null;
  /** This device's time (ms) when the hold ends; null without a hold. */
  deadline: number | null;
}

export function useHold(): Hold {
  const lang = useLocale();
  const { data, dataUpdatedAt } = useQuery(currentCheckoutQuery(lang));
  const checkout = data ?? null;
  // The answer's own time left, counted from when it arrived.
  const deadline = useMemo(
    () => (checkout ? holdDeadline(checkout, dataUpdatedAt) : null),
    [checkout, dataUpdatedAt],
  );
  return { checkout, deadline };
}

/** Seconds left until `deadline`, ticking while the component is mounted. */
export function useSecondsLeft(deadline: number): number {
  return secondsLeft(deadline, useNow());
}

export interface HoldEvents {
  /**
   * The hold with this id ended on the server (expired, or found expired by a request): forget it,
   * refresh its seat map and tell the visitor. Ignored when that hold is already gone. `payment`:
   * found at payment, so the message also says nothing was charged.
   */
  expire: (checkoutId: string, when?: 'payment') => void;
}

export const HoldEventsContext = createContext<HoldEvents | null>(null);

export function useHoldEvents(): HoldEvents {
  const events = use(HoldEventsContext);
  if (!events) throw new Error('useHoldEvents must be used inside <HoldProvider>');
  return events;
}

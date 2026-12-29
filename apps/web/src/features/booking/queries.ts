/**
 * Booking queries (docs/02 §8.2): the showtime, its seat map and the visitor's current hold.
 */
import {
  getCurrentCheckout,
  getShowtime,
  getShowtimeSeats,
  type Checkout,
  type Locale,
} from '@smart-cinema/shared';
import { queryOptions, type QueryClient } from '@tanstack/react-query';

import { apiRequest } from '../../lib/api';

export function showtimeQuery(language: Locale, id: string) {
  return queryOptions({
    queryKey: ['showtime', language, id],
    queryFn: ({ signal }) => apiRequest(getShowtime, { params: { id }, language, signal }),
    staleTime: 30_000,
  });
}

/**
 * Fetched each time the map opens; while it is open, live events keep it current (docs/04 §12).
 * Seats carry no text, so the key has no language.
 */
export function seatMapQuery(id: string) {
  return queryOptions({
    queryKey: ['seatMap', id],
    queryFn: ({ signal }) => apiRequest(getShowtimeSeats, { params: { id }, signal }),
    staleTime: 0,
  });
}

export function checkoutKey(language: Locale) {
  return ['checkout', language] as const;
}

/**
 * The visitor's active hold, or null. Read once per visit (the header's hold chip shows it on every
 * page), then replaced by the answer of each hold request.
 */
export function currentCheckoutQuery(language: Locale) {
  return queryOptions({
    queryKey: checkoutKey(language),
    queryFn: async ({ signal }): Promise<Checkout | null> =>
      (await apiRequest(getCurrentCheckout, { language, signal })).checkout,
    staleTime: 30_000,
  });
}

/** Keeps a hold request's answer as the current hold; an ended checkout leaves none. */
export function storeCheckout(client: QueryClient, language: Locale, checkout: Checkout | null) {
  // Copies in other languages have the old seats: fetch them again if the language changes.
  void client.invalidateQueries({
    queryKey: ['checkout'],
    predicate: (query) => query.queryKey[1] !== language,
    refetchType: 'none',
  });
  client.setQueryData(checkoutKey(language), checkout?.status === 'active' ? checkout : null);
}

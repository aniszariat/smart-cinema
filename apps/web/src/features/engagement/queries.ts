/**
 * What the customer did with films (docs/01 R-01, R-02): ratings, watchlist and the films they can
 * rate. Keys start with `customer`, so signing out forgets them.
 */
import { getMyFilms, getWatchlist, type Locale } from '@smart-cinema/shared';
import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';

import { apiRequest } from '../../lib/api';
import { CUSTOMER_QUERY, useAuth } from '../auth/authContext';

export function myFilmsKey() {
  return [CUSTOMER_QUERY, 'myFilms'] as const;
}

export function myFilmsQuery() {
  return queryOptions({
    queryKey: myFilmsKey(),
    queryFn: ({ signal }) => apiRequest(getMyFilms, { signal }),
    staleTime: 30_000,
  });
}

/** The customer's films, or nothing for a guest or a staff account (no request is made). */
export function useMyFilms() {
  const { user } = useAuth();
  return useQuery({ ...myFilmsQuery(), enabled: user?.role === 'customer' }).data;
}

export function watchlistKey() {
  return [CUSTOMER_QUERY, 'watchlist'] as const;
}

export function watchlistQuery(language: Locale) {
  return queryOptions({
    queryKey: [...watchlistKey(), language],
    queryFn: async ({ signal }) => (await apiRequest(getWatchlist, { language, signal })).items,
    staleTime: 30_000,
  });
}

/** After the watchlist changes: the badges, the watchlist page and recommendations (docs/05 §A2). */
export function refreshAfterWatchlist(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: myFilmsKey() });
  void client.invalidateQueries({ queryKey: watchlistKey() });
  void client.invalidateQueries({ queryKey: ['recommendations'] });
}

/** After a rating changes: the customer's films, film averages and recommendations. */
export function refreshAfterRating(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: myFilmsKey() });
  void client.invalidateQueries({ queryKey: ['film'] });
  void client.invalidateQueries({ queryKey: ['recommendations'] });
}

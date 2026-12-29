/**
 * What the customer did with films (docs/01 R-01, R-02): ratings, watchlist and the films they can
 * rate. Keys start with `customer`, so signing out forgets them.
 */
import { getMyFilms } from '@smart-cinema/shared';
import { queryOptions, type QueryClient } from '@tanstack/react-query';

import { apiRequest } from '../../lib/api';
import { CUSTOMER_QUERY } from '../auth/authContext';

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

/** After a rating changes: the customer's films, film averages and recommendations. */
export function refreshAfterRating(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: myFilmsKey() });
  void client.invalidateQueries({ queryKey: ['film'] });
  void client.invalidateQueries({ queryKey: ['recommendations'] });
}

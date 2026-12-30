import { getAdminShowtime, getPlanner, type Locale } from '@smart-cinema/shared';
import { keepPreviousData, queryOptions, type QueryClient } from '@tanstack/react-query';

import { apiRequest } from '../../../lib/api';
import { adminKey } from '../queries';

/**
 * One day of the planner: the cinemas in scope with their screens, and the day's showtimes. While
 * another day loads, the last one stays, so the create form keeps its cinemas and screens.
 */
export function plannerQuery(language: Locale, date: string, cinemaId: string | undefined) {
  return queryOptions({
    queryKey: adminKey('showtimes', 'planner', language, date, cinemaId ?? 'all'),
    queryFn: ({ signal }) =>
      apiRequest(getPlanner, {
        query: { date, ...(cinemaId ? { cinemaId } : {}) },
        language,
        signal,
      }),
    placeholderData: keepPreviousData,
  });
}

/** One showtime with its figures and seat map. */
export function adminShowtimeQuery(id: string, language: Locale) {
  return queryOptions({
    queryKey: adminKey('showtimes', 'detail', id, language),
    queryFn: ({ signal }) => apiRequest(getAdminShowtime, { params: { id }, language, signal }),
  });
}

/** After a change: the planner, the dashboard's showtimes and the films' programme read again. */
export function refreshShowtimes(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: adminKey('showtimes') }),
    queryClient.invalidateQueries({ queryKey: adminKey('dashboard') }),
    queryClient.invalidateQueries({ queryKey: adminKey('films') }),
  ]);
}

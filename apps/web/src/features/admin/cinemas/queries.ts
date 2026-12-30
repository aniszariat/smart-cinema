import {
  getAdminCinema,
  getCinemaPrices,
  getScreenLayout,
  type Locale,
} from '@smart-cinema/shared';
import { queryOptions, type QueryClient } from '@tanstack/react-query';

import { apiRequest } from '../../../lib/api';
import { adminKey } from '../queries';

export function adminCinemaQuery(id: string, language: Locale) {
  return queryOptions({
    queryKey: adminKey('cinemas', 'detail', id, language),
    queryFn: ({ signal }) => apiRequest(getAdminCinema, { params: { id }, language, signal }),
  });
}

export function cinemaPricesQuery(id: string) {
  return queryOptions({
    queryKey: adminKey('cinemas', 'prices', id),
    queryFn: ({ signal }) => apiRequest(getCinemaPrices, { params: { id }, signal }),
  });
}

export function screenLayoutQuery(screenId: string) {
  return queryOptions({
    queryKey: adminKey('screens', 'layout', screenId),
    queryFn: ({ signal }) => apiRequest(getScreenLayout, { params: { id: screenId }, signal }),
  });
}

/**
 * After a change to a cinema, a screen or a layout: every cinema list and page, their prices, and
 * the planner, whose screens and capacities follow.
 */
export function refreshCinemas(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: adminKey('cinemas') }),
    queryClient.invalidateQueries({ queryKey: adminKey('showtimes') }),
  ]).then(() => undefined);
}

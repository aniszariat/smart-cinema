import {
  getAdminFilm,
  getAdminFilms,
  searchTmdb,
  type AdminFilmListQuery,
  type Locale,
} from '@smart-cinema/shared';
import { queryOptions, type QueryClient } from '@tanstack/react-query';

import { apiRequest } from '../../../lib/api';
import { adminKey } from '../queries';

/** One page of the catalogue, newest release first, and whether the TMDB import is offered. */
export function adminFilmsQuery(language: Locale, query: AdminFilmListQuery) {
  return queryOptions({
    queryKey: adminKey('films', 'list', language, query),
    queryFn: ({ signal }) => apiRequest(getAdminFilms, { query, language, signal }),
  });
}

/** Whether a TMDB key is set, for the import screen opened by its address. */
export function tmdbEnabledQuery(language: Locale) {
  return queryOptions({
    ...adminFilmsQuery(language, { pageSize: 1 }),
    select: (data) => data.tmdbEnabled,
  });
}

export function adminFilmQuery(id: string) {
  return queryOptions({
    queryKey: adminKey('films', 'detail', id),
    queryFn: ({ signal }) => apiRequest(getAdminFilm, { params: { id }, signal }),
  });
}

export function tmdbSearchQuery(language: Locale, q: string) {
  return queryOptions({
    queryKey: adminKey('films', 'tmdb', language, q),
    queryFn: ({ signal }) => apiRequest(searchTmdb, { query: { q }, language, signal }),
    enabled: q !== '',
    staleTime: 5 * 60_000,
  });
}

/** After a film is added, imported or changed: every film list, page and search, and the planner. */
export function refreshFilms(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: adminKey('films') }),
    queryClient.invalidateQueries({ queryKey: adminKey('showtimes') }),
  ]).then(() => undefined);
}

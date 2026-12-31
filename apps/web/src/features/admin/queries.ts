/**
 * Back-office data used by the shell and by several pages. Keys start with `admin`, so signing out
 * forgets them; each page keeps its own queries next to it.
 */
import {
  getAdminCinemas,
  getAdminFeedback,
  getAdminFilms,
  type Locale,
} from '@smart-cinema/shared';
import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '../../lib/api';
import { ADMIN_QUERY } from '../auth/authContext';

export const adminKey = (...parts: readonly unknown[]) => [ADMIN_QUERY, ...parts] as const;

/** The cinemas in the user's scope (all of them for a super admin), with their cities. */
export function adminCinemasQuery(language: Locale) {
  return queryOptions({
    queryKey: adminKey('cinemas', 'list', language),
    queryFn: ({ signal }) => apiRequest(getAdminCinemas, { language, signal }),
    staleTime: 60_000,
  });
}

/**
 * Every film, by title, for filters and the showtime planner (the catalogue is small: one page
 * holds it).
 */
export function adminFilmChoicesQuery(language: Locale) {
  return queryOptions({
    queryKey: adminKey('films', 'choices', language),
    queryFn: async ({ signal }) =>
      (await apiRequest(getAdminFilms, { query: { pageSize: 100 }, language, signal })).items
        .map((film) => ({
          id: film.id,
          title: film.title,
          runtimeMinutes: film.runtimeMinutes,
          isPublished: film.isPublished,
        }))
        .sort((a, b) => a.title.localeCompare(b.title, language)),
    staleTime: 60_000,
  });
}

/** How many screening reviews nobody has looked at yet, for the menu's badge. */
export function newFeedbackQuery(language: Locale, cinemaId: string | undefined) {
  return queryOptions({
    queryKey: adminKey('feedback', 'new-count', cinemaId ?? 'all'),
    queryFn: async ({ signal }) =>
      (
        await apiRequest(getAdminFeedback, {
          query: { status: 'new', pageSize: 1, ...(cinemaId ? { cinemaId } : {}) },
          language,
          signal,
        })
      ).counts.new,
    staleTime: 60_000,
  });
}

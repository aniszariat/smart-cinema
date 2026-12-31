/**
 * Catalogue queries (docs/02 §8.2). Every key starts with the resource and the language, so switching
 * language fetches the texts again, and data shared by several pages (a film, the cinema list) is
 * fetched once.
 */
import {
  getCinema,
  getCinemas,
  getCinemaShowtimes,
  getFilm,
  getFilms,
  getFilmShowtimes,
  getGenres,
  getRecommendations,
  getSimilarFilms,
  type FilmListQuery,
  type Locale,
} from '@smart-cinema/shared';
import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import { apiRequest } from '../../lib/api';

/** Cinemas, genres and films change rarely: they stay fresh for 5 minutes. */
const CATALOGUE_STALE_MS = 5 * 60_000;

export function cinemasQuery(language: Locale) {
  return queryOptions({
    queryKey: ['cinemas', language],
    queryFn: ({ signal }) => apiRequest(getCinemas, { language, signal }),
    staleTime: CATALOGUE_STALE_MS,
    select: (data) => data.cinemas,
  });
}

export function cinemaQuery(language: Locale, slug: string) {
  return queryOptions({
    queryKey: ['cinema', language, slug],
    queryFn: ({ signal }) => apiRequest(getCinema, { params: { slug }, language, signal }),
    staleTime: CATALOGUE_STALE_MS,
  });
}

export function genresQuery(language: Locale) {
  return queryOptions({
    queryKey: ['genres', language],
    queryFn: ({ signal }) => apiRequest(getGenres, { language, signal }),
    staleTime: CATALOGUE_STALE_MS,
    select: (data) => data.genres,
  });
}

export function filmsQuery(language: Locale, query: FilmListQuery) {
  return queryOptions({
    queryKey: ['films', language, query],
    queryFn: ({ signal }) => apiRequest(getFilms, { query, language, signal }),
    // While a new search or filter loads, the previous results stay on screen.
    placeholderData: keepPreviousData,
    select: (data) => data.films,
  });
}

export function filmQuery(language: Locale, slug: string) {
  return queryOptions({
    queryKey: ['film', language, slug],
    queryFn: ({ signal }) => apiRequest(getFilm, { params: { slug }, language, signal }),
    staleTime: CATALOGUE_STALE_MS,
  });
}

/** Showtimes change as seats sell: the default 30-second freshness applies. */
export function filmShowtimesQuery(
  language: Locale,
  slug: string,
  filters: { cinema?: string; date?: string },
) {
  return queryOptions({
    queryKey: ['film-showtimes', language, slug, filters],
    queryFn: ({ signal }) =>
      apiRequest(getFilmShowtimes, { params: { slug }, query: filters, language, signal }),
    placeholderData: keepPreviousData,
  });
}

export function cinemaShowtimesQuery(language: Locale, slug: string, date: string | undefined) {
  return queryOptions({
    queryKey: ['cinema-showtimes', language, slug, date],
    queryFn: ({ signal }) =>
      apiRequest(getCinemaShowtimes, { params: { slug }, query: { date }, language, signal }),
    placeholderData: keepPreviousData,
  });
}

/**
 * Personal picks for a signed-in customer; popular films for guests and new customers, counted at
 * their last chosen cinema when there is one (docs/05 §A5). The key changes with the session, since
 * signing in or out invalidates every query.
 */
export function recommendationsQuery(language: Locale, cinema: string | undefined) {
  return queryOptions({
    queryKey: ['recommendations', language, cinema],
    queryFn: ({ signal }) =>
      apiRequest(getRecommendations, { query: { limit: 8, cinema }, language, signal }),
    staleTime: CATALOGUE_STALE_MS,
  });
}

/** "You might also like" on a film page: the same for every visitor (docs/05 §A6). */
export function similarFilmsQuery(language: Locale, slug: string) {
  return queryOptions({
    queryKey: ['similar', language, slug],
    queryFn: async ({ signal }) =>
      (
        await apiRequest(getSimilarFilms, {
          params: { slug },
          query: { limit: 8 },
          language,
          signal,
        })
      ).items,
    staleTime: CATALOGUE_STALE_MS,
  });
}

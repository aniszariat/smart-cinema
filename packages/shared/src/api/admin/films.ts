/**
 * Back office: the film catalogue and the TMDB import (docs/01 AD-04). One catalogue for the whole
 * chain: super admins create, import and edit films; managers read them to plan showtimes.
 *
 * An imported film starts unpublished, with the age rating chosen by hand (TMDB has none for
 * Tunisia), and stays editable. An unpublished film is hidden from customers. Films are unpublished
 * rather than deleted, so bookings and reports keep their history.
 *
 * Media (poster, backdrop, trailer) are addresses (docs/02 §4.5): TMDB's for imported films, or
 * links typed into the form.
 *
 * Errors: FILM_EXISTS (409) when the TMDB film was already imported; NOT_FOUND (404) for the TMDB
 * endpoints when no TMDB key is set (`tmdbEnabled` is false and the import is hidden).
 */
import { z } from 'zod';

import { defineEndpoint } from '../../endpoint';
import { ageRatingSchema, creditRoleSchema } from '../../enums';
import {
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  languageCodeSchema,
  mediaUrlSchema,
  slugSchema,
} from '../../primitives';
import { filmStatusSchema, genreSchema } from '../catalogue';
import { flagQuerySchema, pageQuery, pagedSchema } from './common';

export const filmSourceSchema = z.enum(['tmdb', 'manual']);
export type FilmSource = z.infer<typeof filmSourceSchema>;

/** Which interface languages have a title and a synopsis. */
export const translationsDoneSchema = z.object({
  fr: z.boolean(),
  ar: z.boolean(),
  en: z.boolean(),
  de: z.boolean(),
});
export type TranslationsDone = z.infer<typeof translationsDoneSchema>;

export const adminFilmSummarySchema = z.object({
  id: idSchema,
  slug: slugSchema,
  title: z.string().min(1),
  originalTitle: z.string().min(1),
  year: z.number().int(),
  directors: z.array(z.string()),
  releaseDate: isoDateSchema,
  runtimeMinutes: z.number().int().positive(),
  ageRating: ageRatingSchema,
  genres: z.array(genreSchema),
  status: filmStatusSchema,
  isPublished: z.boolean(),
  translations: translationsDoneSchema,
  source: filmSourceSchema,
  posterUrl: mediaUrlSchema.nullable(),
});
export type AdminFilmSummary = z.infer<typeof adminFilmSummarySchema>;

export const adminFilmListQuerySchema = z.object({
  /** Words of the title, original title or a director; accents and case are ignored. */
  q: z.string().trim().max(100).optional(),
  status: z.enum(['now_showing', 'coming_soon', 'not_showing', 'unpublished']).optional(),
  genre: slugSchema.optional(),
  /** Only films with a language missing its title or synopsis. */
  missing: flagQuerySchema,
  ...pageQuery,
});
export type AdminFilmListQuery = z.input<typeof adminFilmListQuerySchema>;

/** Newest release first. */
export const getAdminFilms = defineEndpoint({
  method: 'GET',
  path: '/admin/films',
  query: adminFilmListQuerySchema,
  response: pagedSchema(adminFilmSummarySchema).extend({
    /** Whether a TMDB key is set: the import screen is offered only then. */
    tmdbEnabled: z.boolean(),
  }),
});

export const SYNOPSIS_MAX_LENGTH = 1000;

/** A language's text; empty strings mean "not translated yet" (customers see English). */
export const filmTextSchema = z.object({
  title: z.string().trim().max(200),
  synopsis: z.string().trim().max(SYNOPSIS_MAX_LENGTH),
});

export const filmCreditSchema = z.object({
  role: creditRoleSchema,
  name: z.string().trim().min(1).max(100),
  /** Cast only. */
  character: z.string().trim().max(100).nullable(),
});
export type FilmCredit = z.infer<typeof filmCreditSchema>;

/** The film form. English needs a title: it is what customers see when their language is empty. */
export const filmInputSchema = z.object({
  originalTitle: z.string().trim().min(1).max(200),
  originalLanguage: languageCodeSchema,
  year: z.number().int().min(1888).max(2100),
  releaseDate: isoDateSchema,
  runtimeMinutes: z.number().int().min(1).max(600),
  ageRating: ageRatingSchema,
  /** Genre slugs, as listed by GET /genres. */
  genres: z.array(slugSchema).max(6),
  texts: z.object({
    fr: filmTextSchema,
    ar: filmTextSchema,
    en: filmTextSchema.extend({ title: z.string().trim().min(1).max(200) }),
    de: filmTextSchema,
  }),
  /** Directors, producers, writers and composers, then the cast in billing order. */
  credits: z.array(filmCreditSchema).max(60),
  posterUrl: mediaUrlSchema.nullable(),
  backdropUrl: mediaUrlSchema.nullable(),
  /** A video page, such as a YouTube link. */
  trailerUrl: mediaUrlSchema.nullable(),
  isPublished: z.boolean(),
});
export type FilmInput = z.infer<typeof filmInputSchema>;

export const adminFilmSchema = filmInputSchema.extend({
  id: idSchema,
  slug: slugSchema,
  status: filmStatusSchema,
  source: filmSourceSchema,
  tmdbId: z.number().int().positive().nullable(),
  importedAt: isoDateTimeSchema.nullable(),
  /** Upcoming scheduled showtimes, and in how many cinemas. */
  upcomingShowtimes: z.number().int().nonnegative(),
  showingCinemas: z.number().int().nonnegative(),
});
export type AdminFilm = z.infer<typeof adminFilmSchema>;

export const getAdminFilm = defineEndpoint({
  method: 'GET',
  path: '/admin/films/:id',
  response: adminFilmSchema,
});

/** Super admins only. Answers 201; the slug comes from the original title and year. */
export const createFilm = defineEndpoint({
  method: 'POST',
  path: '/admin/films',
  body: filmInputSchema,
  response: adminFilmSchema,
});

/** Super admins only. */
export const updateFilm = defineEndpoint({
  method: 'PUT',
  path: '/admin/films/:id',
  body: filmInputSchema,
  response: adminFilmSchema,
});

/* ---------- TMDB import ---------- */

export const tmdbResultSchema = z.object({
  tmdbId: z.number().int().positive(),
  title: z.string().min(1),
  originalTitle: z.string().min(1),
  year: z.number().int().nullable(),
  directors: z.array(z.string()),
  runtimeMinutes: z.number().int().positive().nullable(),
  /** Matched to the catalogue's genres. */
  genres: z.array(genreSchema),
  /** Main cast in billing order. */
  cast: z.array(z.string()),
  /** In the request language, else English. */
  synopsis: z.string(),
  posterUrl: mediaUrlSchema.nullable(),
  /** Which interface languages TMDB has a title and synopsis for. */
  texts: translationsDoneSchema,
  /** The catalogue film already imported from it, if any. */
  filmId: idSchema.nullable(),
});
export type TmdbResult = z.infer<typeof tmdbResultSchema>;

/** Super admins only. At most 10 results, most relevant first. */
export const searchTmdb = defineEndpoint({
  method: 'GET',
  path: '/admin/films/tmdb/search',
  query: z.object({ q: z.string().trim().min(1).max(100) }),
  response: z.object({ results: z.array(tmdbResultSchema) }),
});

/** Super admins only. Creates the film, unpublished, with every language TMDB has. Answers 201. */
export const importTmdbFilm = defineEndpoint({
  method: 'POST',
  path: '/admin/films/tmdb/import',
  body: z.object({ tmdbId: z.number().int().positive(), ageRating: ageRatingSchema }),
  response: adminFilmSchema,
});

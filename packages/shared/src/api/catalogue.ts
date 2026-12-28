/**
 * Catalogue (docs/02 §6, "Catalogue"): cinemas, genres, films, showtimes and seat maps. Public: guests
 * and customers read the same data. Texts come in the language of the Accept-Language header, with
 * film texts falling back to English (BR-16). Times are UTC; the web app shows them in Africa/Tunis.
 *
 * Only upcoming showtimes are listed: a showtime leaves the lists when it starts (sales close, BR-08).
 */
import { z } from 'zod';

import { defineEndpoint } from '../endpoint';
import { ageRatingSchema, filmFormatSchema, seatTypeSchema, showtimeStatusSchema } from '../enums';
import {
  idSchema,
  isoDateSchema,
  isoDateTimeSchema,
  languageCodeSchema,
  mediaUrlSchema,
  priceTndSchema,
  queryListSchema,
  slugSchema,
} from '../primitives';

/* ---------- Cinemas ---------- */

/** A city, named in the request language. Cities are data, like genres (docs/03 §3). */
export const citySchema = z.object({ slug: slugSchema, name: z.string().min(1) });
export type City = z.infer<typeof citySchema>;

export const screenSchema = z.object({
  id: idSchema,
  /** e.g. "Salle 3". */
  name: z.string().min(1),
  formats: z.array(filmFormatSchema).min(1),
  /** People the room seats, a couple seat counting as 2. */
  capacity: z.number().int().positive(),
});
export type Screen = z.infer<typeof screenSchema>;

/** The short form of a cinema, used inside showtimes, checkouts and assistant cards. */
export const cinemaRefSchema = z.object({
  id: idSchema,
  slug: slugSchema,
  name: z.string().min(1),
  city: citySchema,
});
export type CinemaRef = z.infer<typeof cinemaRefSchema>;

export const cinemaSchema = cinemaRefSchema.extend({
  address: z.string(),
  phone: z.string(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  /** Every format its screens show, in the order 2D, 3D, IMAX, 4DX. */
  formats: z.array(filmFormatSchema),
  screens: z.array(screenSchema),
});
export type Cinema = z.infer<typeof cinemaSchema>;

export const priceSchema = z.object({
  format: filmFormatSchema,
  seatType: seatTypeSchema,
  priceTnd: priceTndSchema,
});
export type Price = z.infer<typeof priceSchema>;

export const cinemaDetailSchema = cinemaSchema.extend({ prices: z.array(priceSchema) });
export type CinemaDetail = z.infer<typeof cinemaDetailSchema>;

export const getCinemas = defineEndpoint({
  method: 'GET',
  path: '/cinemas',
  response: z.object({ cinemas: z.array(cinemaSchema) }),
});

export const getCinema = defineEndpoint({
  method: 'GET',
  path: '/cinemas/:slug',
  response: cinemaDetailSchema,
});

/* ---------- Genres ---------- */

export const genreSchema = z.object({ slug: slugSchema, name: z.string().min(1) });
export type Genre = z.infer<typeof genreSchema>;

export const getGenres = defineEndpoint({
  method: 'GET',
  path: '/genres',
  response: z.object({ genres: z.array(genreSchema) }),
});

/* ---------- Films ---------- */

/**
 * - `now_showing`: has upcoming showtimes in the next 14 days
 * - `coming_soon`: released after today
 * - `not_showing`: neither (the film page still opens)
 */
export const filmStatusSchema = z.enum(['now_showing', 'coming_soon', 'not_showing']);
export type FilmStatus = z.infer<typeof filmStatusSchema>;

export const filmRatingSchema = z.object({
  /** Average of the customers' 1–5 star ratings. */
  average: z.number().min(1).max(5),
  count: z.number().int().positive(),
});
export type FilmRating = z.infer<typeof filmRatingSchema>;

export const filmSummarySchema = z.object({
  id: idSchema,
  slug: slugSchema,
  /** In the request language, else English, else the original title. */
  title: z.string().min(1),
  originalTitle: z.string().min(1),
  /** Production year, e.g. 2010 for Inception. */
  year: z.number().int().min(1888).max(2100),
  /** Release date in Tunisia; decides "coming soon". */
  releaseDate: isoDateSchema,
  runtimeMinutes: z.number().int().positive(),
  ageRating: ageRatingSchema,
  genres: z.array(genreSchema),
  /** Poster image, 2:3. Demo films have generated posters (docs/01 §8). */
  posterUrl: mediaUrlSchema.nullable(),
  status: filmStatusSchema,
  /** Formats of its upcoming showtimes, in the order 2D, 3D, IMAX, 4DX. */
  formats: z.array(filmFormatSchema),
  /** Null until the film has ratings. */
  rating: filmRatingSchema.nullable(),
});
export type FilmSummary = z.infer<typeof filmSummarySchema>;

export const personSchema = z.object({
  name: z.string().min(1),
  photoUrl: mediaUrlSchema.nullable(),
});
export type Person = z.infer<typeof personSchema>;

export const castMemberSchema = personSchema.extend({ character: z.string().nullable() });
export type CastMember = z.infer<typeof castMemberSchema>;

export const filmDetailSchema = filmSummarySchema.extend({
  tagline: z.string().nullable(),
  synopsis: z.string(),
  originalLanguage: languageCodeSchema,
  /** Wide image for the page header, 16:9 or wider. */
  backdropUrl: mediaUrlSchema.nullable(),
  /** Trailer page (for example a video site link); the web app hides the button when it's null. */
  trailerUrl: mediaUrlSchema.nullable(),
  directors: z.array(personSchema),
  producers: z.array(personSchema),
  /** In billing order. */
  cast: z.array(castMemberSchema),
});
export type FilmDetail = z.infer<typeof filmDetailSchema>;

/** Original version (with or without subtitles) or dubbed. */
export const versionSchema = z.enum(['original', 'dubbed']);
export type Version = z.infer<typeof versionSchema>;

export const filmListQuerySchema = z.object({
  status: z.enum(['now_showing', 'coming_soon']).default('now_showing'),
  /** Words of the title, original title, a director or a cast member; accents and case are ignored. */
  q: z.string().trim().max(100).optional(),
  /** Films in any of these genres. */
  genre: queryListSchema(slugSchema).optional(),
  /*
   * Showtime filters: a film matches when one of its upcoming showtimes meets all of them at once.
   * Coming-soon films have no showtimes, so these filters leave none.
   */
  city: slugSchema.optional(),
  cinema: slugSchema.optional(),
  /** Day in Africa/Tunis. */
  date: isoDateSchema.optional(),
  format: queryListSchema(filmFormatSchema).optional(),
  version: queryListSchema(versionSchema).optional(),
});
export type FilmListQuery = z.input<typeof filmListQuerySchema>;

/** Now-showing films come newest release first; coming-soon films soonest first. */
export const getFilms = defineEndpoint({
  method: 'GET',
  path: '/films',
  query: filmListQuerySchema,
  response: z.object({ films: z.array(filmSummarySchema) }),
});

export const getFilm = defineEndpoint({
  method: 'GET',
  path: '/films/:slug',
  response: filmDetailSchema,
});

/* ---------- Showtimes ---------- */

/** A showtime in a list (film page, cinema page). */
export const showtimeSchema = z.object({
  id: idSchema,
  startsAt: isoDateTimeSchema,
  endsAt: isoDateTimeSchema,
  format: filmFormatSchema,
  audioLanguage: languageCodeSchema,
  /** Null when there are no subtitles. */
  subtitleLanguage: languageCodeSchema.nullable(),
  version: versionSchema,
  screen: z.object({ id: idSchema, name: z.string().min(1) }),
  /** Standard seat price for this format at this cinema. */
  fromPriceTnd: priceTndSchema,
  /** Fewer than 15% of the seats are left (C-04). */
  almostFull: z.boolean(),
});
export type Showtime = z.infer<typeof showtimeSchema>;

/** Which days have showtimes, and the showtimes of one of them. */
const scheduleDays = {
  /** Days (Africa/Tunis) in the next 14 with at least one upcoming showtime, in order. */
  dates: z.array(isoDateSchema),
  /** The day returned: the one asked for, else the first of `dates`; null when `dates` is empty. */
  date: isoDateSchema.nullable(),
};

export const filmShowtimesQuerySchema = z.object({
  /** Only this cinema. */
  cinema: slugSchema.optional(),
  date: isoDateSchema.optional(),
});

/** A film's showtimes for one day, grouped by cinema (C-04). Groups and times are in order. */
export const getFilmShowtimes = defineEndpoint({
  method: 'GET',
  path: '/films/:slug/showtimes',
  query: filmShowtimesQuerySchema,
  response: z.object({
    ...scheduleDays,
    cinemas: z.array(z.object({ cinema: cinemaRefSchema, showtimes: z.array(showtimeSchema) })),
  }),
});

export const cinemaShowtimesQuerySchema = z.object({ date: isoDateSchema.optional() });

/** A cinema's schedule for one day, grouped by film (C-05). Groups and times are in order. */
export const getCinemaShowtimes = defineEndpoint({
  method: 'GET',
  path: '/cinemas/:slug/showtimes',
  query: cinemaShowtimesQuerySchema,
  response: z.object({
    ...scheduleDays,
    films: z.array(z.object({ film: filmSummarySchema, showtimes: z.array(showtimeSchema) })),
  }),
});

/** One showtime with everything the seat map and the checkout show. */
export const showtimeDetailSchema = showtimeSchema.extend({
  status: showtimeStatusSchema,
  /** Scheduled and not started yet (BR-08). */
  salesOpen: z.boolean(),
  film: filmSummarySchema,
  cinema: cinemaRefSchema,
  /** Price of each seat type in this showtime's format. */
  prices: z.array(z.object({ seatType: seatTypeSchema, priceTnd: priceTndSchema })).min(1),
});
export type ShowtimeDetail = z.infer<typeof showtimeDetailSchema>;

/** Also answers for started or cancelled showtimes, with `salesOpen: false`. */
export const getShowtime = defineEndpoint({
  method: 'GET',
  path: '/showtimes/:id',
  response: showtimeDetailSchema,
});

/* ---------- Seat map ---------- */

/**
 * A seat's state as the requester sees it (docs/04 §12): an expired hold is `available`, and seats
 * held by the requester's own checkout are `mine`. Nobody else learns who holds a seat.
 */
export const seatMapStatusSchema = z.enum(['available', 'held', 'booked', 'blocked', 'mine']);
export type SeatMapStatus = z.infer<typeof seatMapStatusSchema>;

export const seatSchema = z.object({
  id: idSchema,
  /** "A" is the front row, nearest the screen. */
  row: z.string().min(1),
  number: z.number().int().positive(),
  /** Grid position; columns without seats are aisles. A couple seat takes 2 columns. */
  gridRow: z.number().int().nonnegative(),
  gridCol: z.number().int().nonnegative(),
  type: seatTypeSchema,
  /** People: 2 for a couple seat. */
  capacity: z.literal([1, 2]),
  status: seatMapStatusSchema,
});
export type Seat = z.infer<typeof seatSchema>;

export const seatMapSchema = z.object({
  showtimeId: idSchema,
  /** Size of the grid. */
  rows: z.number().int().positive(),
  columns: z.number().int().positive(),
  seats: z.array(seatSchema),
});
export type SeatMap = z.infer<typeof seatMapSchema>;

/** Live changes arrive as `seats:changed` events in the room `showtime:<id>` (docs/04 §12). */
export const getShowtimeSeats = defineEndpoint({
  method: 'GET',
  path: '/showtimes/:id/seats',
  response: seatMapSchema,
});

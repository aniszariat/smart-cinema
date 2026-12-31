/**
 * Ratings, watchlist and screening feedback (docs/01 R-01 to R-03). Signed-in customers only.
 *
 * Errors:
 * - FORBIDDEN (403): rating a film the customer hasn't watched (BR-12)
 * - FEEDBACK_CLOSED (409): feedback already sent for the booking, or more than 7 days after the show
 * - NOT_FOUND (404): no such film, or a booking of someone else
 */
import { z } from 'zod';

import { REVIEW_MAX_LENGTH } from '../constants';
import { defineEndpoint } from '../endpoint';
import { feedbackReasonSchema } from '../enums';
import { idSchema, isoDateTimeSchema } from '../primitives';
import { myRatingSchema } from './account';
import { cinemaRefSchema, filmSummarySchema } from './catalogue';

/** An empty review is no review. */
const optionalText = z
  .string()
  .trim()
  .max(REVIEW_MAX_LENGTH)
  .nullable()
  .default(null)
  .transform((text) => (text === '' ? null : text));

export const rateFilmBodySchema = z.object({
  stars: z.number().int().min(1).max(5),
  review: optionalText,
});

/** Rates a film, or changes the rating: one per film per customer (BR-12). */
export const rateFilm = defineEndpoint({
  method: 'PUT',
  path: '/films/:id/rating',
  body: rateFilmBodySchema,
  response: myRatingSchema,
});

/** Answers 204, also when there was no rating. */
export const removeRating = defineEndpoint({
  method: 'DELETE',
  path: '/films/:id/rating',
  response: z.undefined(),
});

export const watchlistItemSchema = z.object({
  film: filmSummarySchema,
  addedAt: isoDateTimeSchema,
  /** The film's next showtime anywhere, or null (coming soon, or nothing planned). */
  nextShowtime: z
    .object({ id: idSchema, startsAt: isoDateTimeSchema, cinema: cinemaRefSchema })
    .nullable(),
});
export type WatchlistItem = z.infer<typeof watchlistItemSchema>;

/** Newest first. */
export const getWatchlist = defineEndpoint({
  method: 'GET',
  path: '/watchlist',
  response: z.object({ items: z.array(watchlistItemSchema) }),
});

/** Adds the film; adding it twice changes nothing. Answers 204. */
export const addToWatchlist = defineEndpoint({
  method: 'PUT',
  path: '/watchlist/:filmId',
  response: z.undefined(),
});

/** Answers 204, also when the film wasn't on it. */
export const removeFromWatchlist = defineEndpoint({
  method: 'DELETE',
  path: '/watchlist/:filmId',
  response: z.undefined(),
});

export const feedbackBodySchema = z
  .object({
    score: z.number().int().min(1).max(5),
    reasons: z
      .array(feedbackReasonSchema)
      .max(feedbackReasonSchema.options.length)
      .refine((reasons) => new Set(reasons).size === reasons.length, { error: 'Each reason once' }),
    comment: optionalText,
  })
  // A score of 3 or lower needs at least one reason (BR-13).
  .refine((body) => body.score > 3 || body.reasons.length > 0, {
    error: 'Pick at least one reason',
    path: ['reasons'],
  });

export const feedbackSchema = z.object({
  score: z.number().int().min(1).max(5),
  reasons: z.array(feedbackReasonSchema),
  comment: z.string().nullable(),
  createdAt: isoDateTimeSchema,
});
export type Feedback = z.infer<typeof feedbackSchema>;

/** Feedback on the screening (the cinema, not the film), once per booking within 7 days. Answers 201. */
export const sendFeedback = defineEndpoint({
  method: 'POST',
  path: '/bookings/:id/feedback',
  body: feedbackBodySchema,
  response: feedbackSchema,
});

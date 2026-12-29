/**
 * Recommendations (docs/05 Part A): personal for signed-in customers, popular films for guests and
 * customers without history. Each film carries the one reason that added most to its score; the web
 * app writes the sentence from the reason's kind and values, in the visitor's language.
 */
import { z } from 'zod';

import { defineEndpoint } from '../endpoint';
import { slugSchema } from '../primitives';
import { filmSummarySchema } from './catalogue';

/** Reasons of docs/05 §A4. Names (films, cinemas, genres, people) come in the request language. */
export const recommendationReasonSchema = z.discriminatedUnion('kind', [
  /** "On your watchlist", plus "now showing at {cinema}" when relevant. */
  z.object({ kind: z.literal('watchlist'), cinema: z.string().nullable() }),
  /** "Because you watched {film}". */
  z.object({ kind: z.literal('similar_watched'), film: z.string() }),
  /** "Because you rated {film} {stars} stars". */
  z.object({
    kind: z.literal('similar_rated'),
    film: z.string(),
    stars: z.number().int().min(1).max(5),
  }),
  /** "From {director}, director of {film}". */
  z.object({ kind: z.literal('director'), director: z.string(), film: z.string() }),
  /** "Because you like {genre}". */
  z.object({ kind: z.literal('genre'), genre: z.string() }),
  /** "Popular this week at {cinema}", or "Popular this week" when cinema is null. */
  z.object({ kind: z.literal('popular'), cinema: z.string().nullable() }),
  /** "Highly rated by Smart Cinema audiences". */
  z.object({ kind: z.literal('quality') }),
  /** "Similar to {film}": the film page's "You might also like" (docs/05 §A6). */
  z.object({ kind: z.literal('similar'), film: z.string() }),
]);
export type RecommendationReason = z.infer<typeof recommendationReasonSchema>;

export const recommendationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(10),
  /**
   * The visitor's usual cinema when the server doesn't know it (a guest's last chosen cinema):
   * popularity is then counted at that cinema (docs/05 §A5).
   */
  cinema: slugSchema.optional(),
});

export const recommendationsSchema = z.object({
  /** False when these are popular films rather than personal picks (guests, no history yet). */
  personal: z.boolean(),
  items: z.array(z.object({ film: filmSummarySchema, reason: recommendationReasonSchema })),
});
export type Recommendations = z.infer<typeof recommendationsSchema>;

export const getRecommendations = defineEndpoint({
  method: 'GET',
  path: '/recommendations',
  query: recommendationsQuerySchema,
  response: recommendationsSchema,
});

/**
 * "You might also like" on a film page (docs/05 §A6): films now showing or coming soon that share
 * the director, cast or genres, the closest first. The same for every visitor, so guests see it too.
 */
export const getSimilarFilms = defineEndpoint({
  method: 'GET',
  path: '/films/:slug/similar',
  query: z.object({ limit: z.coerce.number().int().min(1).max(20).default(8) }),
  response: z.object({
    items: z.array(z.object({ film: filmSummarySchema, reason: recommendationReasonSchema })),
  }),
});

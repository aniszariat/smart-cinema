/**
 * Recommendation scoring of the mock API, as approved in the D2 prototype (docs/05 Part A). Each
 * signal adds to a film's score and offers a reason; the strongest reason is shown.
 *
 * - watchlist: +5
 * - like a film the customer watched and didn't dislike: same director 3, shared cast (at most 3),
 *   shared genres (Jaccard × 4); the closest liked film gives the reason, ties to the higher-rated
 * - favourite genres: +2 each
 * - popularity: rank among films now showing, × 1.5
 * - quality: average rating from 3 to 5 stars, 0 to 1
 *
 * The top 10, with at most 3 films of the same main genre.
 */
import type { RecommendationReason } from '@smart-cinema/shared';

import type { MockFilm } from './catalogue';

export interface Taste {
  /** Films of confirmed bookings whose showtime has ended. */
  watched: readonly MockFilm[];
  /** Films of upcoming bookings: not recommended, the customer already has tickets. */
  booked: ReadonlySet<MockFilm>;
  ratings: ReadonlyMap<MockFilm, number>;
  watchlist: readonly MockFilm[];
  /** Genre slugs. */
  genres: readonly string[];
}

export interface RecommendContext {
  /** Films now showing or coming within 30 days. */
  candidates: readonly MockFilm[];
  /** 0 to 1: 1 for the most popular film now showing, 0 when not showing. */
  popularity: (film: MockFilm) => number;
  genreName: (slug: string) => string;
  /** Where a watchlist film shows next, if it is showing. */
  nextCinema: (film: MockFilm) => string | null;
  limit: number;
}

const MAX_PER_GENRE = 3;

function jaccard(a: readonly string[], b: readonly string[]): number {
  const union = new Set([...a, ...b]).size;
  if (union === 0) return 0;
  const inB = new Set(b);
  return a.filter((x) => inB.has(x)).length / union;
}

/** How close two films are: director, then cast and genres. */
export function similarity(a: MockFilm, b: MockFilm): { director: number; rest: number } {
  const director = a.demo.directors.some((d) => b.demo.directors.includes(d)) ? 3 : 0;
  const cast = Math.min(3, a.demo.cast.filter((c) => b.demo.cast.includes(c)).length);
  return { director, rest: cast + jaccard(a.demo.genres, b.demo.genres) * 4 };
}

export function hasTaste(taste: Taste): boolean {
  return (
    taste.watched.length > 0 ||
    taste.ratings.size > 0 ||
    taste.watchlist.length > 0 ||
    taste.genres.length > 0
  );
}

export function recommend(
  taste: Taste,
  context: RecommendContext,
): { film: MockFilm; reason: RecommendationReason }[] {
  const seen = new Set(taste.watched);
  const liked = taste.watched.filter((film) => (taste.ratings.get(film) ?? 3) >= 3);
  const stars = (film: MockFilm) => taste.ratings.get(film) ?? 3.5;

  const scored = context.candidates
    .filter((film) => !seen.has(film) && !taste.booked.has(film))
    .map((film) => {
      const signals: [number, RecommendationReason][] = [];
      if (taste.watchlist.includes(film)) {
        signals.push([5, { kind: 'watchlist', cinema: context.nextCinema(film) }]);
      }

      let best: { value: number; director: number; rest: number; film: MockFilm } | null = null;
      for (const other of liked) {
        const parts = similarity(film, other);
        const value = parts.director + parts.rest;
        if (value <= 0) continue;
        if (
          !best ||
          value > best.value ||
          (value === best.value && stars(other) > stars(best.film))
        )
          best = { value, ...parts, film: other };
      }
      if (best) {
        const rated = taste.ratings.get(best.film);
        const director = best.film.demo.directors.find((d) => film.demo.directors.includes(d));
        const title = best.film.demo.originalTitle;
        signals.push([
          best.value,
          best.director >= best.rest && director
            ? { kind: 'director', director, film: title }
            : rated !== undefined && rated >= 4
              ? { kind: 'similar_rated', film: title, stars: rated }
              : { kind: 'similar_watched', film: title },
        ]);
      }

      const favourites = film.demo.genres.filter((g) => taste.genres.includes(g));
      const [favourite] = favourites;
      if (favourite) {
        signals.push([
          2 * favourites.length,
          { kind: 'genre', genre: context.genreName(favourite) },
        ]);
      }
      const popularity = context.popularity(film);
      if (popularity > 0) signals.push([popularity * 1.5, { kind: 'popular', cinema: null }]);
      const quality = Math.min(1, Math.max(0, (film.demo.demoRating.average - 3) / 2));
      signals.push([quality, { kind: 'quality' }]);

      signals.sort((a, b) => b[0] - a[0]);
      const score = signals.reduce((sum, [value]) => sum + value, 0);
      return { film, score, reason: signals[0]?.[1] ?? { kind: 'quality' as const } };
    })
    .sort((a, b) => b.score - a.score || a.film.demo.slug.localeCompare(b.film.demo.slug));

  const perGenre = new Map<string, number>();
  const top: { film: MockFilm; reason: RecommendationReason }[] = [];
  for (const { film, reason } of scored) {
    const genre = film.demo.genres[0] ?? '';
    const count = (perGenre.get(genre) ?? 0) + 1;
    perGenre.set(genre, count);
    if (count <= MAX_PER_GENRE) top.push({ film, reason });
    if (top.length === context.limit) break;
  }
  return top;
}

/** "You might also like" (docs/05 §A6): the same for every visitor. */
export function similarFilms(
  film: MockFilm,
  candidates: readonly MockFilm[],
  limit: number,
): MockFilm[] {
  return candidates
    .filter((other) => other !== film)
    .map((other) => {
      const parts = similarity(other, film);
      return { film: other, value: parts.director + parts.rest };
    })
    .filter((x) => x.value > 0)
    .sort(
      (a, b) =>
        b.value - a.value ||
        b.film.demo.demoRating.average - a.film.demo.demoRating.average ||
        a.film.demo.slug.localeCompare(b.film.demo.slug),
    )
    .slice(0, limit)
    .map((x) => x.film);
}

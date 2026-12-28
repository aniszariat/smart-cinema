import type { FilmSummary } from '@smart-cinema/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { RatingStars } from '../../components/RatingStars';
import { useLocale } from '../../app/language';
import { formatRuntime } from '../../lib/format';
import { AgeBadge } from './AgeBadge';
import { Poster } from './Poster';

/**
 * A poster card linking to the film page. In grids it shows the first genre, length, age rating and
 * score; in scroll rows (`compact`) only the title and the `extra` line.
 */
export function FilmCard({
  film,
  compact = false,
  extra,
  eager,
}: {
  film: FilmSummary;
  compact?: boolean;
  extra?: ReactNode;
  eager?: boolean;
}) {
  const lang = useLocale();
  const genre = film.genres[0]?.name;
  return (
    <Link
      to={`/${lang}/films/${film.slug}`}
      className="group grid content-start gap-2.5 rounded-card text-text no-underline"
    >
      <Poster
        film={film}
        eager={eager}
        className="transition-transform duration-200 ease-standard group-hover:-translate-y-0.75 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0"
      />
      <span className="line-clamp-2 font-semibold group-hover:underline">{film.title}</span>
      {!compact && (
        <>
          <span className="-mt-1.5 text-small text-muted">
            {genre ? `${genre} · ` : ''}
            {formatRuntime(film.runtimeMinutes, lang)}
          </span>
          <span className="flex flex-wrap items-center gap-2 text-small">
            <AgeBadge age={film.ageRating} />
            {film.rating && <RatingStars average={film.rating.average} />}
          </span>
        </>
      )}
      {extra}
    </Link>
  );
}

/** Grid of film cards: 2 columns on phones up to 6 on wide screens (docs/06 §9). */
export const filmGridClass =
  'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6';

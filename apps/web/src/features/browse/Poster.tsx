import type { FilmSummary } from '@smart-cinema/shared';

import { cx } from '../../components/cx';

/**
 * A film's 2:3 poster. It sits next to the film's title, so it is decorative (empty alt). Films
 * without a poster get a plain tile with the title.
 */
export function Poster({
  film,
  className,
  eager = false,
}: {
  film: Pick<FilmSummary, 'title' | 'posterUrl'>;
  className?: string;
  /** Load at once (the first screen) instead of when scrolled near. */
  eager?: boolean;
}) {
  const frame = cx(
    'relative aspect-[2/3] w-full overflow-hidden rounded-card bg-surface-raised',
    className,
  );
  if (!film.posterUrl) {
    return (
      <div className={cx(frame, 'grid place-items-end p-3')} aria-hidden="true">
        <span className="font-brand text-lg leading-tight font-semibold text-muted">
          {film.title}
        </span>
      </div>
    );
  }
  return (
    <div className={frame}>
      <img
        src={film.posterUrl}
        alt=""
        width={400}
        height={600}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className="size-full object-cover"
      />
    </div>
  );
}

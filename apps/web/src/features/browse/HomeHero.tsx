import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { buttonClass } from '../../components/buttonClass';
import { containerClass } from '../../components/layout';
import { Icon } from '../../components/Icon';
import { useLocale } from '../../app/language';
import { formatList, formatRuntime } from '../../lib/format';
import { AgeBadge } from './AgeBadge';
import { filmQuery } from './queries';

/**
 * The featured film over its backdrop. The text stays white on a dark veil in both themes, and the
 * picture fades into the page at the bottom.
 */
export function HomeHero({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const { data: film } = useQuery(filmQuery(lang, slug));

  if (!film) return <div className="h-105 bg-surface" aria-hidden="true" />;

  // The special formats the film shows in, such as "IMAX and 4DX".
  const special = film.formats.filter((format) => format !== '2D');

  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden bg-[#1A0A0E] text-white"
    >
      {film.backdropUrl && (
        <img
          src={film.backdropUrl}
          alt=""
          className="absolute inset-0 -z-20 size-full object-cover"
          fetchPriority="high"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,rgb(20_10_12/0.88),rgb(20_10_12/0.55)_48%,transparent_78%)] rtl:bg-[linear-gradient(to_left,rgb(20_10_12/0.88),rgb(20_10_12/0.55)_48%,transparent_78%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 -z-10 h-18 bg-linear-to-t from-bg to-transparent"
      />
      <div
        className={`${containerClass} grid justify-items-start gap-4 pt-14 pb-33 lg:pt-24 lg:pb-37`}
      >
        {special.length > 0 && (
          <span className="inline-flex min-h-8 items-center gap-2 rounded-full border border-white/30 bg-[rgb(20_10_12/0.55)] px-3 text-small leading-none font-medium">
            <Icon name="spark" size={16} className="text-[#F2B84B]" />
            {t('home.hero.formats', { formats: formatList(special, lang) })}
          </span>
        )}
        <h1 id="hero-title" className="max-w-[18ch] text-display">
          {film.title}
        </h1>
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-white/88">
          <span className="num">{film.year}</span>
          <span aria-hidden="true">·</span>
          <span>{formatRuntime(film.runtimeMinutes, lang)}</span>
          <AgeBadge age={film.ageRating} onMedia />
          <span aria-hidden="true">·</span>
          <span>
            {formatList(
              film.genres.slice(0, 2).map((g) => g.name),
              lang,
            )}
          </span>
        </p>
        <p className="line-clamp-3 max-w-[52ch] text-white/88">{film.synopsis}</p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Link
            to={`/${lang}/films/${film.slug}`}
            className={buttonClass({ variant: 'primary', size: 'lg' })}
          >
            {t('home.hero.book')}
          </Link>
          {film.trailerUrl && (
            <a
              href={film.trailerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass({ variant: 'on-media', size: 'lg' })}
            >
              <Icon name="play" />
              {t('film.trailer')}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

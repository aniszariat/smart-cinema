import { upcomingDays, type FilmDetail } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { Button } from '../../components/Button';
import { buttonClass } from '../../components/buttonClass';
import { Card } from '../../components/Card';
import { cx } from '../../components/cx';
import { EmptyState } from '../../components/EmptyState';
import { SelectField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { RatingStars } from '../../components/RatingStars';
import { Skeleton } from '../../components/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/Tabs';
import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { NotFoundPage } from '../../app/NotFoundPage';
import { saveCinema, savedCinema } from '../../app/preferences';
import { formatDay, formatList, formatRuntime } from '../../lib/format';
import { useMyFilms } from '../engagement/queries';
import { RateSheet } from '../engagement/RateSheet';
import { useWatchlist } from '../engagement/useWatchlist';
import { ReasonLine } from '../recommendations/ReasonLine';
import { AgeBadge } from './AgeBadge';
import { DateStrip } from './DateStrip';
import { FilmCard } from './FilmCard';
import { isNotFound } from './notFound';
import { Poster } from './Poster';
import { QueryError } from './QueryError';
import { cinemasQuery, filmQuery, filmShowtimesQuery, similarFilmsQuery } from './queries';
import { ScrollRow } from './ScrollRow';
import { ShowtimeGroups } from './ShowtimeGroups';

/**
 * Film page (docs/01 C-03, C-04): details with the watchlist button and the customer's rating, then
 * cinema → date → time, then "You might also like" (docs/05 §A6).
 */
export function FilmPage() {
  const { t } = useTranslation();
  const lang = useLocale();
  const { slug = '' } = useParams();
  const film = useQuery(filmQuery(lang, slug));
  useDocumentTitle(film.data?.title);

  if (film.isError) {
    if (isNotFound(film.error)) return <NotFoundPage />;
    return (
      <div className={`${containerClass} pt-8`}>
        <QueryError onRetry={() => void film.refetch()} />
      </div>
    );
  }
  if (!film.data) {
    return (
      <div
        className={`${containerClass} grid grid-cols-[112px_1fr] gap-4 pt-12 md:grid-cols-[200px_1fr] md:gap-8`}
      >
        <Skeleton className="aspect-[2/3] rounded-card" />
        <div className="grid content-end gap-3">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      </div>
    );
  }

  return (
    <>
      <FilmHeader film={film.data} />
      <div className={containerClass}>
        <Tabs defaultValue="showtimes">
          <TabsList aria-label={film.data.title}>
            <TabsTrigger value="showtimes">{t('film.tabs.showtimes')}</TabsTrigger>
            <TabsTrigger value="about">{t('film.tabs.about')}</TabsTrigger>
          </TabsList>
          <TabsContent value="showtimes">
            <FilmShowtimes film={film.data} />
          </TabsContent>
          <TabsContent value="about">
            <AboutFilm film={film.data} />
          </TabsContent>
        </Tabs>
      </div>
      <SimilarFilms film={film.data} />
    </>
  );
}

function FilmHeader({ film }: { film: FilmDetail }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const directors = formatList(
    film.directors.map((d) => d.name),
    lang,
  );
  const watchlist = useWatchlist(film);
  const actions = (className: string, block: boolean) =>
    (film.trailerUrl ?? watchlist.available) && (
      <div className={cx('flex gap-3', className)}>
        {film.trailerUrl && (
          <a
            href={film.trailerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cx(buttonClass({ variant: 'on-media' }), block && 'flex-1')}
          >
            <Icon name="play" />
            {t('film.trailer')}
          </a>
        )}
        {watchlist.available && (
          <Button
            variant="on-media"
            aria-pressed={watchlist.onList}
            loading={watchlist.busy}
            className={cx(block && 'flex-1')}
            onClick={watchlist.toggle}
          >
            <Icon
              name={watchlist.onList ? 'bookmark-filled' : 'bookmark'}
              className={cx(watchlist.onList && 'text-gold')}
            />
            {t('nav.watchlist')}
          </Button>
        )}
      </div>
    );

  return (
    <section className="relative isolate overflow-hidden bg-[#140F12] text-white">
      {film.backdropUrl && (
        <img
          src={film.backdropUrl}
          alt=""
          className="absolute inset-0 -z-20 size-full object-cover opacity-85"
          fetchPriority="high"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(20_15_18/0.97)_8%,rgb(20_15_18/0.7)_55%,rgb(20_15_18/0.45))]"
      />
      <div className={`${containerClass} pt-3 pb-7`}>
        <Link
          to={`/${lang}/films`}
          className="group inline-flex min-h-11 items-center gap-2 text-white/90 no-underline"
        >
          <Icon name="arrow-start" size={20} />
          <span className="group-hover:underline">{t('film.back')}</span>
        </Link>
        <div className="mt-2 grid grid-cols-[112px_minmax(0,1fr)] items-end gap-4 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
          <Poster film={film} eager />
          <div className="grid justify-items-start gap-2.5">
            <h1 className="text-h1">{film.title}</h1>
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-white/86">
              <span className="num">{film.year}</span>
              <span aria-hidden="true">·</span>
              <span>{formatRuntime(film.runtimeMinutes, lang)}</span>
              <AgeBadge age={film.ageRating} onMedia />
            </p>
            <p className="text-white/86">
              {formatList(
                film.genres.map((g) => g.name),
                lang,
              )}
            </p>
            {film.rating && (
              <RatingStars
                average={film.rating.average}
                count={film.rating.count}
                className="[&_.text-muted]:text-white/70"
              />
            )}
            {directors && (
              <p className="text-white/86">{t('film.directedBy', { name: directors })}</p>
            )}
            <MyFilmLine film={film} onList={watchlist.onList} />
            {actions('mt-1 hidden md:flex', false)}
          </div>
        </div>
        {actions('mt-4 md:hidden', true)}
      </div>
    </section>
  );
}

/** "On your watchlist" and the customer's rating, or "Rate this film" once they've seen it. */
function MyFilmLine({ film, onList }: { film: FilmDetail; onList: boolean }) {
  const { t } = useTranslation();
  const mine = useMyFilms();
  const [rating, setRating] = useState(false);
  const canRate = mine?.watched.includes(film.id) ?? false;
  const rated = mine?.ratings.find((r) => r.filmId === film.id) ?? null;
  if (!onList && !canRate) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {onList && (
        <span className="inline-flex items-center gap-1 text-small font-medium text-gold">
          <Icon name="bookmark-filled" size={14} />
          {t('watchlist.badge')}
        </span>
      )}
      {canRate && (
        <>
          <Button
            variant="on-media"
            size="sm"
            aria-label={
              rated ? t('rate.editLabel', { film: film.title, n: rated.stars }) : undefined
            }
            onClick={() => {
              setRating(true);
            }}
          >
            <Icon name="star" size={16} className="text-gold" />
            {rated ? t('rate.yours', { n: rated.stars }) : t('film.rate')}
          </Button>
          <RateSheet film={film} current={rated} open={rating} onOpenChange={setRating} />
        </>
      )}
    </p>
  );
}

function SimilarFilms({ film }: { film: FilmDetail }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const similar = useQuery(similarFilmsQuery(lang, film.slug));
  if (!similar.data || similar.data.length === 0) return null;
  return (
    <ScrollRow title={t('recommendations.also')} className={cx(containerClass, 'mt-12')}>
      {similar.data.map(({ film: other, reason }) => (
        <FilmCard key={other.id} film={other} compact extra={<ReasonLine reason={reason} />} />
      ))}
    </ScrollRow>
  );
}

function FilmShowtimes({ film }: { film: FilmDetail }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const cinemas = useQuery(cinemasQuery(lang));
  const [cinema, setCinema] = useState(savedCinema);
  const [date, setDate] = useState<string>();
  // A remembered cinema that no longer exists is ignored.
  const cinemaFilter = cinemas.data?.some((c) => c.slug === cinema) ? cinema : undefined;
  const showtimes = useQuery({
    ...filmShowtimesQuery(lang, film.slug, { cinema: cinemaFilter, date }),
    enabled: film.status !== 'coming_soon' && cinemas.isFetched,
  });

  if (film.status === 'coming_soon') {
    const release = formatDay(film.releaseDate, lang, { day: 'numeric', month: 'long' });
    return (
      <Card className="flex items-start gap-4 p-5">
        <span className="grid size-11 flex-none place-items-center rounded-card bg-surface-raised text-gold">
          <Icon name="clock" />
        </span>
        <div>
          <h2 className="font-body text-h3">{t('film.soon.title', { date: release })}</h2>
          <p className="mt-1 text-muted">{t('film.soon.body')}</p>
        </div>
      </Card>
    );
  }

  const data = showtimes.data;
  return (
    <div>
      <div className="mb-6 grid gap-4 md:grid-cols-[280px_minmax(0,1fr)] md:items-end">
        <SelectField
          label={t('filters.cinema')}
          value={cinemaFilter ?? ''}
          onChange={(event) => {
            const slug = event.target.value || undefined;
            setCinema(slug);
            saveCinema(slug);
          }}
        >
          <option value="">{t('filters.allCinemas')}</option>
          {cinemas.data?.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <DateStrip
          days={upcomingDays()}
          selected={data?.date ?? null}
          available={data?.dates ?? []}
          onSelect={setDate}
        />
      </div>

      {showtimes.isError ? (
        <QueryError onRetry={() => void showtimes.refetch()} />
      ) : !data ? (
        <Skeleton className="h-48 rounded-card" />
      ) : data.cinemas.length === 0 ? (
        <EmptyState
          icon="clock"
          title={t(data.dates.length ? 'film.noShowsThatDay' : 'film.noShows')}
        />
      ) : (
        <div className="grid gap-4">
          {data.cinemas.map(({ cinema: place, showtimes: list }) => (
            <Card key={place.id} className="p-4">
              <section aria-labelledby={`cinema-${place.id}`}>
                <header className="mb-3.5 flex flex-wrap items-baseline justify-between gap-3">
                  <h3 id={`cinema-${place.id}`} className="font-body text-h3">
                    <Link
                      to={`/${lang}/cinemas/${place.slug}`}
                      className="text-text no-underline hover:underline"
                    >
                      {place.name}
                    </Link>
                  </h3>
                  <span className="text-small text-muted">{place.city.name}</span>
                </header>
                <ShowtimeGroups showtimes={list} />
              </section>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
}

function AboutFilm({ film }: { film: FilmDetail }) {
  const { t } = useTranslation();
  const lang = useLocale();
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-12">
      <div>
        <h2 className="font-body text-h3">{t('film.synopsis')}</h2>
        {film.tagline && <p className="mt-2 font-medium">{film.tagline}</p>}
        <p className="mt-2 max-w-[66ch] text-[1.0625rem] leading-[calc(1.6*var(--lh))]">
          {film.synopsis}
        </p>
        {film.cast.length > 0 && (
          <>
            <h2 className="mt-7 font-body text-h3">{t('film.cast')}</h2>
            <ul className="scroll-row mt-3 flex gap-4 pb-2">
              {film.cast.map((person) => (
                <li
                  key={`${person.name}-${person.character ?? ''}`}
                  className="grid w-23 flex-none justify-items-center gap-2 text-center text-small"
                >
                  {person.photoUrl ? (
                    <img
                      src={person.photoUrl}
                      alt=""
                      loading="lazy"
                      className="size-18 rounded-full border border-border object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="grid size-18 place-items-center rounded-full border border-border bg-surface-raised font-brand text-xl font-semibold text-muted"
                      dir="ltr"
                    >
                      {initials(person.name)}
                    </span>
                  )}
                  <span>{person.name}</span>
                  {person.character && (
                    <span className="-mt-1.5 text-caption text-muted">{person.character}</span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <dl className="m-0 grid h-fit grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2.5">
        {film.originalTitle !== film.title && (
          <>
            <dt className="text-muted">{t('film.originalTitle')}</dt>
            <dd className="m-0" lang={film.originalLanguage}>
              {film.originalTitle}
            </dd>
          </>
        )}
        {film.directors.length > 0 && (
          <>
            <dt className="text-muted">{t('film.director')}</dt>
            <dd className="m-0">
              {formatList(
                film.directors.map((d) => d.name),
                lang,
              )}
            </dd>
          </>
        )}
        {film.producers.length > 0 && (
          <>
            <dt className="text-muted">{t('film.producers')}</dt>
            <dd className="m-0">
              {formatList(
                film.producers.map((p) => p.name),
                lang,
              )}
            </dd>
          </>
        )}
        <dt className="text-muted">{t('film.genres')}</dt>
        <dd className="m-0">
          {formatList(
            film.genres.map((g) => g.name),
            lang,
          )}
        </dd>
        <dt className="text-muted">{t('film.runtime')}</dt>
        <dd className="m-0">{formatRuntime(film.runtimeMinutes, lang)}</dd>
        <dt className="text-muted">{t('film.year')}</dt>
        <dd className="num m-0">{film.year}</dd>
      </dl>
    </div>
  );
}

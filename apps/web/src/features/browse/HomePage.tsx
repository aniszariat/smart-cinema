import {
  upcomingDays,
  tunisToday,
  type FilmSummary,
  type RecommendationReason,
} from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { SelectField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { Skeleton } from '../../components/Skeleton';
import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { saveCinema, savedCinema } from '../../app/preferences';
import { formatDay, formatDayOption } from '../../lib/format';
import { FilmCard, filmGridClass } from './FilmCard';
import { HomeHero } from './HomeHero';
import { QueryError } from './QueryError';
import { cinemasQuery, filmsQuery, recommendationsQuery } from './queries';
import { ScrollRow } from './ScrollRow';

/** Home (docs/06 §9): featured film, showtime finder, now showing, popular and coming soon. */
export function HomePage() {
  const { t } = useTranslation();
  const lang = useLocale();
  useDocumentTitle(undefined);
  const nowShowing = useQuery(filmsQuery(lang, { status: 'now_showing' }));
  const comingSoon = useQuery(filmsQuery(lang, { status: 'coming_soon' }));
  // Read once: the finder below may change the saved cinema without reshuffling this row.
  const [usualCinema] = useState(savedCinema);
  const popular = useQuery(recommendationsQuery(lang, usualCinema));

  // Films come newest release first, so the first is the latest now-showing film.
  const featured = nowShowing.data?.[0];

  return (
    <>
      {featured ? (
        <HomeHero slug={featured.slug} />
      ) : (
        <div className="h-105 bg-surface" aria-hidden="true" />
      )}

      <div className={`${containerClass} relative z-10 -mt-22`}>
        <ShowtimeFinder />
      </div>

      <section aria-labelledby="now-showing" className={`${containerClass} mt-12`}>
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 id="now-showing" className="text-h2">
            {t('home.nowShowing')}
          </h2>
          <Link
            to={`/${lang}/films`}
            className="inline-flex min-h-11 items-center gap-1 font-medium text-link"
          >
            {t('home.seeAllFilms')}
            <Icon name="chevron-end" size={16} />
          </Link>
        </div>
        {nowShowing.isError ? (
          <QueryError onRetry={() => void nowShowing.refetch()} />
        ) : (
          <div className={filmGridClass}>
            {nowShowing.data
              ? nowShowing.data
                  .slice(0, 12)
                  .map((film, index) => <FilmCard key={film.id} film={film} eager={index < 6} />)
              : Array.from({ length: 12 }, (_, index) => (
                  <Skeleton key={index} className="aspect-[2/3] rounded-card" />
                ))}
          </div>
        )}
      </section>

      {popular.data && popular.data.items.length > 0 && (
        <ScrollRow title={t('home.popular')} className={`${containerClass} mt-12`}>
          {popular.data.items.map(({ film, reason }) => (
            <FilmCard key={film.id} film={film} compact extra={<ReasonLine reason={reason} />} />
          ))}
        </ScrollRow>
      )}

      {comingSoon.data && comingSoon.data.length > 0 && (
        <ScrollRow title={t('home.comingSoon')} className={`${containerClass} mt-12`}>
          {comingSoon.data.map((film) => (
            <FilmCard key={film.id} film={film} compact extra={<ReleaseLine film={film} />} />
          ))}
        </ScrollRow>
      )}
    </>
  );
}

/** Pick a cinema and a day, then see the films showing there (the film list, filtered). */
function ShowtimeFinder() {
  const { t } = useTranslation();
  const lang = useLocale();
  const navigate = useNavigate();
  const cinemas = useQuery(cinemasQuery(lang));
  const [cinema, setCinema] = useState(() => savedCinema() ?? '');
  const [date, setDate] = useState('');
  const today = tunisToday();

  const showFilms = () => {
    const params = new URLSearchParams();
    if (cinema) params.set('cinema', cinema);
    if (date) params.set('date', date);
    const search = params.toString();
    void navigate(`/${lang}/films${search ? `?${search}` : ''}`);
  };

  return (
    <Card className="p-4 sm:px-6 sm:py-5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          showFilms();
        }}
        aria-labelledby="finder-title"
        className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto] sm:gap-4 xl:grid-cols-[auto_1fr_1fr_auto]"
      >
        <h2
          id="finder-title"
          className="font-body text-h3 sm:col-span-full xl:col-span-1 xl:me-2 xl:self-center"
        >
          {t('home.finder.title')}
        </h2>
        <SelectField
          label={t('filters.cinema')}
          value={cinema}
          onChange={(event) => {
            setCinema(event.target.value);
            saveCinema(event.target.value || undefined);
          }}
        >
          <option value="">{t('filters.allCinemas')}</option>
          {cinemas.data?.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('filters.date')}
          value={date}
          onChange={(event) => {
            setDate(event.target.value);
          }}
        >
          <option value="">{t('filters.anyDay')}</option>
          {upcomingDays().map((day) => (
            <option key={day} value={day}>
              {formatDayOption(day, today, lang)}
            </option>
          ))}
        </SelectField>
        <Button type="submit">
          <Icon name="search" />
          {t('home.finder.submit')}
        </Button>
      </form>
    </Card>
  );
}

/** Why a film is suggested. Guests only get popularity reasons; customers' own come in F2. */
function ReasonLine({ reason }: { reason: RecommendationReason }) {
  const { t } = useTranslation();
  let text: string | null = null;
  if (reason.kind === 'popular') {
    text = reason.cinema ? t('home.popularAt', { cinema: reason.cinema }) : t('home.popularReason');
  } else if (reason.kind === 'quality') {
    text = t('home.highlyRated');
  }
  if (!text) return null;
  return (
    <span className="flex items-start gap-1.5 text-small text-muted">
      <Icon name="spark" size={16} className="mt-0.5 text-gold" />
      <span>{text}</span>
    </span>
  );
}

function ReleaseLine({ film }: { film: FilmSummary }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const date = formatDay(film.releaseDate, lang, { day: 'numeric', month: 'long' });
  return <span className="text-small text-muted">{t('home.releaseFrom', { date })}</span>;
}

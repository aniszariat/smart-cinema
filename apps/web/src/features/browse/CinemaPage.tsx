import { upcomingDays, type CinemaDetail, type FilmFormat, type Price } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { Badge } from '../../components/Badge';
import { Card } from '../../components/Card';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { Skeleton } from '../../components/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/Tabs';
import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { NotFoundPage } from '../../app/NotFoundPage';
import { formatList, formatNumber, formatPrice, formatRuntime } from '../../lib/format';
import { DateStrip } from './DateStrip';
import { isNotFound } from './notFound';
import { Poster } from './Poster';
import { QueryError } from './QueryError';
import { cinemaQuery, cinemaShowtimesQuery } from './queries';
import { ShowtimeGroups } from './ShowtimeGroups';

/** Cinema page (docs/01 C-05): address, the day's schedule, prices and screens. */
export function CinemaPage() {
  const { t } = useTranslation();
  const lang = useLocale();
  const { slug = '' } = useParams();
  const cinema = useQuery(cinemaQuery(lang, slug));
  useDocumentTitle(cinema.data?.name);

  if (cinema.isError) {
    if (isNotFound(cinema.error)) return <NotFoundPage />;
    return (
      <div className={`${containerClass} pt-8`}>
        <QueryError onRetry={() => void cinema.refetch()} />
      </div>
    );
  }
  if (!cinema.data) {
    return (
      <div className={`${containerClass} grid gap-3 pt-12`}>
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-5 w-2/3" />
      </div>
    );
  }
  const place = cinema.data;
  const maps = `https://www.google.com/maps/search/?api=1&query=${place.latitude},${place.longitude}`;

  return (
    <div className={containerClass}>
      <div className="grid gap-2.5 pt-3">
        <Link
          to={`/${lang}/cinemas`}
          className="group inline-flex min-h-11 items-center gap-2 justify-self-start text-text no-underline"
        >
          <Icon name="arrow-start" size={20} />
          <span className="group-hover:underline">{t('cinema.back')}</span>
        </Link>
        <h1 className="text-h1">{place.name}</h1>
        <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Icon name="pin" size={16} />
            {place.address}
          </span>
          <a
            href={maps}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-link"
          >
            {t('cinema.map')}
            <Icon name="external" size={16} />
          </a>
        </p>
        <p className="flex flex-wrap gap-1.5">
          {place.formats.map((format) => (
            <Badge key={format}>{format}</Badge>
          ))}
          <Badge>
            {t('cinemas.screens', {
              count: place.screens.length,
              n: formatNumber(place.screens.length, lang),
            })}
          </Badge>
        </p>
      </div>
      <Tabs defaultValue="schedule">
        <TabsList aria-label={place.name}>
          <TabsTrigger value="schedule">{t('cinema.tabs.schedule')}</TabsTrigger>
          <TabsTrigger value="info">{t('cinema.tabs.info')}</TabsTrigger>
        </TabsList>
        <TabsContent value="schedule">
          <Schedule slug={place.slug} />
        </TabsContent>
        <TabsContent value="info">
          <PricesAndScreens cinema={place} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Schedule({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const [date, setDate] = useState<string>();
  const schedule = useQuery(cinemaShowtimesQuery(lang, slug, date));
  const data = schedule.data;

  return (
    <div>
      <div className="mb-4">
        <DateStrip
          days={upcomingDays()}
          selected={data?.date ?? null}
          available={data?.dates ?? []}
          onSelect={setDate}
        />
      </div>
      {schedule.isError ? (
        <QueryError onRetry={() => void schedule.refetch()} />
      ) : !data ? (
        <Skeleton className="h-48 rounded-card" />
      ) : data.films.length === 0 ? (
        <EmptyState icon="clock" title={t('cinema.noShows')} />
      ) : (
        <Card className="px-4">
          <ul>
            {data.films.map(({ film, showtimes }) => (
              <li
                key={film.id}
                className="grid grid-cols-[64px_minmax(0,1fr)] gap-4 border-t border-border py-4 first:border-t-0"
              >
                <Link to={`/${lang}/films/${film.slug}`} tabIndex={-1} aria-hidden="true">
                  <Poster film={film} className="rounded-md" />
                </Link>
                <div>
                  <h3 className="font-body text-h3">
                    <Link
                      to={`/${lang}/films/${film.slug}`}
                      className="text-text no-underline hover:underline"
                    >
                      {film.title}
                    </Link>
                  </h3>
                  <p className="mt-0.5 mb-3 text-small text-muted">
                    {formatList(
                      film.genres.slice(0, 2).map((g) => g.name),
                      lang,
                    )}{' '}
                    · {formatRuntime(film.runtimeMinutes, lang)} ·{' '}
                    {film.ageRating === 'all' ? (
                      t('age.all')
                    ) : (
                      <span dir="ltr">{film.ageRating}+</span>
                    )}
                  </p>
                  <ShowtimeGroups showtimes={showtimes} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function PricesAndScreens({ cinema }: { cinema: CinemaDetail }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const byFormat = new Map<FilmFormat, Partial<Record<Price['seatType'], number>>>();
  for (const price of cinema.prices) {
    byFormat.set(price.format, { ...byFormat.get(price.format), [price.seatType]: price.priceTnd });
  }
  const cell = (value: number | undefined) =>
    value === undefined ? '—' : formatPrice(value, lang);

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-12">
      <section aria-labelledby="prices-title">
        <h2 id="prices-title" className="mb-2 font-body text-h3">
          {t('cinema.prices')}
        </h2>
        <div className="scroll-row">
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-small text-muted">
                <th scope="col" className="border-b border-border p-3 text-start font-medium">
                  {t('cinema.format')}
                </th>
                <th scope="col" className="border-b border-border p-3 text-start font-medium">
                  {t('cinema.standardSeat')}
                </th>
                <th scope="col" className="border-b border-border p-3 text-start font-medium">
                  {t('cinema.coupleSeat')}
                </th>
              </tr>
            </thead>
            <tbody>
              {[...byFormat].map(([format, prices]) => (
                <tr key={format}>
                  <th scope="row" className="border-b border-border p-3 text-start font-medium">
                    {format}
                  </th>
                  <td className="num border-b border-border p-3 font-semibold">
                    {cell(prices.standard)}
                  </td>
                  <td className="num border-b border-border p-3 font-semibold">
                    {cell(prices.couple)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section aria-labelledby="screens-title">
        <h2 id="screens-title" className="mb-2 font-body text-h3">
          {t('cinema.screens')}
        </h2>
        <ul>
          {cinema.screens.map((screen) => (
            <li
              key={screen.id}
              className="flex items-center justify-between gap-3 border-b border-border py-3"
            >
              <span>{screen.name}</span>
              <span className="flex flex-wrap justify-end gap-1.5">
                {screen.formats.map((format) => (
                  <Badge key={format} variant="solid">
                    {format}
                  </Badge>
                ))}
                <Badge>
                  {t('cinema.seats', {
                    count: screen.capacity,
                    n: formatNumber(screen.capacity, lang),
                  })}
                </Badge>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

import type { WatchlistItem } from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';

import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { Button } from '../../components/Button';
import { buttonClass } from '../../components/buttonClass';
import { Card } from '../../components/Card';
import { cx } from '../../components/cx';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { Skeleton } from '../../components/Skeleton';
import { formatDay, formatList, formatRuntime } from '../../lib/format';
import { useAuth } from '../auth/authContext';
import { RequireAuth } from '../auth/AuthPages';
import { showtimeWhen } from '../booking/when';
import { Poster } from '../browse/Poster';
import { QueryError } from '../browse/QueryError';
import { watchlistQuery } from './queries';
import { useWatchlist } from './useWatchlist';

/**
 * Watchlist (docs/01 R-02): films to see, newest first, with each one's next showtime. Staff
 * accounts don't keep one (docs/02 §5), so an old link takes them to the films.
 */
export function WatchlistPage() {
  const { t } = useTranslation();
  const lang = useLocale();
  const { user } = useAuth();
  if (user && user.role !== 'customer') return <Navigate replace to={`/${lang}/films`} />;
  return (
    <RequireAuth gate={t('auth.gate.watchlist')}>
      <Watchlist />
    </RequireAuth>
  );
}

function Watchlist() {
  const { t } = useTranslation();
  const lang = useLocale();
  const result = useQuery(watchlistQuery(lang));
  useDocumentTitle(t('nav.watchlist'));
  return (
    <div className={cx(containerClass, 'max-w-3xl pt-6 pb-12')}>
      <h1 id="watchlist-title" tabIndex={-1} className="text-h1 outline-none">
        {t('nav.watchlist')}
      </h1>
      <p className="mt-1 mb-5 text-muted">{t('watchlist.lead')}</p>
      {result.isPending ? (
        <div aria-busy="true" className="grid gap-3">
          <Skeleton className="h-32 w-full rounded-card" />
          <Skeleton className="h-32 w-full rounded-card" />
        </div>
      ) : result.isError ? (
        <QueryError onRetry={() => void result.refetch()} />
      ) : result.data.length === 0 ? (
        <EmptyState
          icon="bookmark"
          title={t('watchlist.empty')}
          action={
            <Link to={`/${lang}/films`} className={buttonClass({ variant: 'primary' })}>
              {t('watchlist.browse')}
            </Link>
          }
        >
          {t('watchlist.emptyLead')}
        </EmptyState>
      ) : (
        <ul className="grid gap-3">
          {result.data.map((item, index) => (
            <li key={item.film.id}>
              <WatchlistRow item={item} next={result.data[index + 1] ?? result.data[index - 1]} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function WatchlistRow({ item, next }: { item: WatchlistItem; next: WatchlistItem | undefined }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const queryClient = useQueryClient();
  const { film, nextShowtime } = item;
  const watchlist = useWatchlist(film);
  const href = `/${lang}/films/${film.slug}`;
  const genres = formatList(
    film.genres.slice(0, 2).map((g) => g.name),
    lang,
  );
  const remove = async () => {
    if (!(await watchlist.remove())) return;
    // The row goes at once; focus moves to the next film, or the heading after the last one.
    queryClient.setQueryData(watchlistQuery(lang).queryKey, (items) =>
      items?.filter((other) => other.film.id !== film.id),
    );
    requestAnimationFrame(() => {
      const target = next ? document.getElementById(`watch-${next.film.id}`) : null;
      (target ?? document.getElementById('watchlist-title'))?.focus();
    });
  };
  return (
    <Card asChild className="grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-4 p-4">
      <article aria-labelledby={`watch-${film.id}`}>
        <Poster film={film} />
        <div className="grid min-w-0 gap-1">
          <h2 className="font-body text-[1.0625rem] leading-snug font-semibold">
            <Link id={`watch-${film.id}`} to={href} className="hover:underline">
              {film.title}
            </Link>
          </h2>
          <p className="text-small text-muted">
            {genres ? `${genres} · ` : ''}
            {formatRuntime(film.runtimeMinutes, lang)}
          </p>
          {nextShowtime ? (
            <p className="text-small">
              {t('watchlist.next', {
                when: showtimeWhen(nextShowtime.startsAt, lang),
                cinema: nextShowtime.cinema.name,
              })}
            </p>
          ) : (
            film.status === 'coming_soon' && (
              <p className="text-small">
                {t('watchlist.from', {
                  date: formatDay(film.releaseDate, lang, { day: 'numeric', month: 'long' }),
                })}
              </p>
            )
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Link to={href} className={buttonClass({ variant: 'secondary', size: 'sm' })}>
              {t('watchlist.see')}
            </Link>
            <Button
              variant="ghost"
              size="sm"
              loading={watchlist.busy}
              aria-label={t('watchlist.removeLabel', { film: film.title })}
              onClick={() => void remove()}
            >
              <Icon name="close" size={16} />
              {t('watchlist.remove')}
            </Button>
          </div>
        </div>
      </article>
    </Card>
  );
}

import { tunisToday, type Booking } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { Badge } from '../../components/Badge';
import { buttonClass } from '../../components/buttonClass';
import { Card } from '../../components/Card';
import { cx } from '../../components/cx';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { Skeleton } from '../../components/Skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/Tabs';
import { formatNumber, formatPrice } from '../../lib/format';
import { RequireAuth } from '../auth/AuthPages';
import { VerifyBanner } from '../auth/VerifyBanner';
import { seatNames } from '../booking/useSeatHold';
import { showtimeWhen } from '../booking/when';
import { Poster } from '../browse/Poster';
import { QueryError } from '../browse/QueryError';
import { PastActions } from './PastActions';
import { bookingsQuery } from './queries';

type Tab = 'upcoming' | 'past';

/** My tickets (docs/01 T-03): upcoming bookings by start time, then past and cancelled ones. */
export function TicketsPage() {
  const { t } = useTranslation();
  return (
    <RequireAuth gate={t('auth.gate.tickets')}>
      <Tickets />
    </RequireAuth>
  );
}

function Tickets() {
  const { t } = useTranslation();
  const lang = useLocale();
  const result = useQuery(bookingsQuery(lang));
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'past' ? 'past' : 'upcoming';
  useDocumentTitle(t('nav.tickets'));

  // The API lists upcoming bookings first by start time, then the rest newest first.
  const all = result.data ?? [];
  const lists: Record<Tab, Booking[]> = {
    upcoming: all.filter((b) => b.upcoming),
    past: all.filter((b) => !b.upcoming),
  };

  return (
    <div className={cx(containerClass, 'max-w-3xl pt-6 pb-12')}>
      <h1 className="mb-4 text-h1">{t('nav.tickets')}</h1>
      <VerifyBanner className="mb-4" />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setParams(value === 'past' ? { tab: 'past' } : {}, { replace: true });
        }}
      >
        <TabsList aria-label={t('nav.tickets')} className="mt-0 mb-4">
          {(['upcoming', 'past'] as const).map((key) => (
            <TabsTrigger key={key} value={key} className="inline-flex items-center gap-2">
              {t(`tickets.${key}`)}
              {result.data && (
                <span className="num rounded-full bg-surface-raised px-2 text-small text-muted">
                  {formatNumber(lists[key].length, lang)}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        {(['upcoming', 'past'] as const).map((key) => (
          <TabsContent key={key} value={key}>
            {result.isPending ? (
              <div aria-busy="true" className="grid gap-3">
                <Skeleton className="h-36 w-full rounded-card" />
                <Skeleton className="h-36 w-full rounded-card" />
              </div>
            ) : result.isError ? (
              <QueryError onRetry={() => void result.refetch()} />
            ) : lists[key].length > 0 ? (
              <ul className="grid gap-3">
                {lists[key].map((booking) => (
                  <li key={booking.id}>
                    <TicketRow booking={booking} />
                  </li>
                ))}
              </ul>
            ) : key === 'upcoming' ? (
              <EmptyState
                icon="ticket"
                title={all.length > 0 ? t('tickets.noneUpcoming') : t('tickets.none')}
                action={
                  <Link to={`/${lang}/films`} className={buttonClass({ variant: 'primary' })}>
                    {t('checkout.noneCta')}
                  </Link>
                }
              >
                {t('tickets.noneLead')}
              </EmptyState>
            ) : (
              <EmptyState icon="clock" title={t('tickets.nonePast')} />
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function TicketRow({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const { showtime } = booking;
  const cancelled = booking.status === 'cancelled';
  const today = booking.upcoming && tunisToday(new Date(showtime.startsAt)) === tunisToday();
  const href = `/${lang}/bookings/${booking.id}`;
  return (
    <Card asChild className="grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-4 p-4">
      <article aria-labelledby={`row-${booking.id}`}>
        <Poster film={showtime.film} className={cx(cancelled && 'opacity-55')} />
        <div className="grid min-w-0 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-body text-[1.0625rem] leading-snug font-semibold">
              <Link id={`row-${booking.id}`} to={href} className="hover:underline">
                {showtime.film.title}
              </Link>
            </h2>
            {cancelled ? (
              <Badge variant="danger">{t('tickets.cancelled')}</Badge>
            ) : (
              today && <Badge variant="solid">{t('common.today')}</Badge>
            )}
          </div>
          <p className="num">{showtimeWhen(showtime.startsAt, lang)}</p>
          <p className="text-small text-muted">
            {showtime.cinema.name} · {showtime.screen.name} · <bdi>{seatNames(booking.seats)}</bdi>
          </p>
          <p dir="ltr" className="justify-self-start text-small text-muted">
            {booking.reference}
          </p>
          {cancelled && (
            <p className="text-small text-muted">
              {booking.cancelReason === 'customer' ? t('tickets.byYou') : t('tickets.byCinema')} ·{' '}
              {t('tickets.refunded', {
                price: formatPrice(booking.refundTnd ?? booking.totalTnd, lang),
              })}
            </p>
          )}
          {!cancelled && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {booking.upcoming ? (
                <Link to={href} className={buttonClass({ variant: 'primary', size: 'sm' })}>
                  <Icon name="ticket" size={16} />
                  {t('tickets.show')}
                </Link>
              ) : (
                <PastActions booking={booking} />
              )}
            </div>
          )}
        </div>
      </article>
    </Card>
  );
}

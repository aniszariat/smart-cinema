import { cancelBooking, tunisToday, type Booking } from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { buttonClass } from '../../components/buttonClass';
import { Card } from '../../components/Card';
import { cx } from '../../components/cx';
import { ConfirmDialog } from '../../components/Dialog';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { Skeleton } from '../../components/Skeleton';
import { useToast } from '../../components/toastContext';
import { ApiError, apiRequest } from '../../lib/api';
import { formatDay, formatPrice } from '../../lib/format';
import { RequireAuth } from '../auth/AuthPages';
import { seatMapQuery } from '../booking/queries';
import { seatNames } from '../booking/useSeatHold';
import { showtimeWhen } from '../booking/when';
import { QueryError } from '../browse/QueryError';
import { CalendarButton } from './CalendarButton';
import { useCancelRule } from './cancelRule';
import { PastActions } from './PastActions';
import { bookingQuery, bookingsKey } from './queries';
import { TicketCard } from './TicketCard';

/**
 * One booking (docs/01 T-03, T-05): the e-ticket, then cancellation while it's upcoming, what
 * happened when it's cancelled, or rating and feedback after the show.
 */
export function TicketPage() {
  const { t } = useTranslation();
  return (
    <RequireAuth gate={t('auth.gate.tickets')}>
      <Ticket />
    </RequireAuth>
  );
}

function Ticket() {
  const { t } = useTranslation();
  const lang = useLocale();
  const { bookingId = '' } = useParams();
  const result = useQuery(bookingQuery(lang, bookingId));
  const frame = cx(containerClass, 'max-w-3xl pt-4 pb-12');
  const back = (
    <Link
      to={`/${lang}/bookings`}
      className={cx(buttonClass({ variant: 'ghost', size: 'sm' }), '-ms-3 mb-3')}
    >
      <Icon name="arrow-start" size={16} />
      {t('nav.tickets')}
    </Link>
  );
  const title = !result.data
    ? t('nav.tickets')
    : result.data.status === 'cancelled'
      ? t('ticket.titleCancelled')
      : result.data.upcoming
        ? t('ticket.titleLive')
        : t('ticket.titlePast');
  useDocumentTitle(title);

  if (result.isPending) {
    return (
      <div className={frame} aria-busy="true">
        {back}
        <Skeleton className="mb-5 h-9 w-56" />
        <Skeleton className="h-96 w-full rounded-card" />
      </div>
    );
  }
  if (result.isError) {
    const missing = result.error instanceof ApiError && result.error.status === 404;
    return (
      <div className={frame}>
        {back}
        {missing ? (
          <EmptyState icon="ticket" title={t('confirmation.missing')} />
        ) : (
          <QueryError onRetry={() => void result.refetch()} />
        )}
      </div>
    );
  }
  const booking = result.data;
  return (
    <div className={frame}>
      {back}
      <h1 className="mb-5 text-h2">{title}</h1>
      <TicketCard booking={booking} />
      {booking.status === 'cancelled' ? (
        <CancelledNote booking={booking} />
      ) : booking.upcoming ? (
        <>
          <div className="mt-4 flex flex-wrap gap-3">
            <CalendarButton booking={booking} />
          </div>
          <Cancellation booking={booking} />
        </>
      ) : (
        <Card asChild className="mt-5 grid gap-3 p-5">
          <section aria-labelledby="after-title">
            <h2 id="after-title" className="font-body text-h3">
              {t('ticket.after')}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <PastActions booking={booking} />
            </div>
          </section>
        </Card>
      )}
    </div>
  );
}

function CancelledNote({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const values = {
    day: booking.cancelledAt
      ? formatDay(tunisToday(new Date(booking.cancelledAt)), lang, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })
      : '',
    price: formatPrice(booking.refundTnd ?? booking.totalTnd, lang),
  };
  return (
    <Alert tone="info" className="mt-5">
      {booking.cancelReason === 'customer'
        ? t('ticket.cancelledByYou', values)
        : t('ticket.cancelledByCinema', values)}
    </Alert>
  );
}

/** The 3-hour rule (BR-04) and, while it allows, the cancel button behind a confirmation. */
function Cancellation({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const rule = useCancelRule(booking);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const price = formatPrice(booking.totalTnd, lang);
  if (!rule) return null;

  const cancel = () => {
    setAsking(false);
    setBusy(true);
    apiRequest(cancelBooking, { params: { id: booking.id }, language: lang })
      .then(
        (cancelled) => {
          queryClient.setQueryData(bookingQuery(lang, booking.id).queryKey, cancelled);
          void queryClient.invalidateQueries({ queryKey: bookingsKey() });
          void queryClient.invalidateQueries({
            queryKey: seatMapQuery(booking.showtime.id).queryKey,
          });
          document.getElementById('main')?.focus();
          toast(
            t('cancel.done', {
              price: formatPrice(cancelled.refundTnd ?? cancelled.totalTnd, lang),
            }),
            {
              tone: 'success',
            },
          );
        },
        (problem: unknown) => {
          const late = problem instanceof ApiError && problem.code === 'CANCELLATION_CLOSED';
          if (late) void queryClient.invalidateQueries({ queryKey: bookingsKey() });
          toast(late ? t('cancel.late') : t('auth.error.generic'), { tone: 'danger' });
        },
      )
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <Card asChild className="mt-5 grid gap-3 p-5">
      <section aria-labelledby="cancel-title">
        <h2 id="cancel-title" className="font-body text-h3">
          {t('cancel.heading')}
        </h2>
        <p>{rule}</p>
        {booking.canCancel && (
          <>
            <p className="text-small text-muted">{t('cancel.refund', { price })}</p>
            <Button
              variant="danger"
              className="justify-self-start"
              loading={busy}
              onClick={() => {
                setAsking(true);
              }}
            >
              {t('cancel.confirm')}
            </Button>
          </>
        )}
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          icon="alert"
          tone="warning"
          title={t('cancel.title')}
          description={t('cancel.body', {
            film: booking.showtime.film.title,
            when: showtimeWhen(booking.showtime.startsAt, lang),
            seats: seatNames(booking.seats),
            price,
          })}
          cancelLabel={t('cancel.keep')}
          confirmLabel={t('cancel.confirm')}
          destructive
          onConfirm={cancel}
        />
      </section>
    </Card>
  );
}

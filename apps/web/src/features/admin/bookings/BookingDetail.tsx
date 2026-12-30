import { cancelAdminBooking, type AdminBooking, type Locale } from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useLocale } from '../../../app/language';
import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/Dialog';
import { useToast } from '../../../components/toastContext';
import { ApiError, apiRequest } from '../../../lib/api';
import { formatPrice } from '../../../lib/format';
import { failure } from '../../auth/useFormAlert';
import { seatNames } from '../../booking/useSeatHold';
import { isNotFound } from '../../browse/notFound';
import { BRAND_NAMES } from '../../checkout/card';
import { formatDayTime } from '../format';
import { useAdminT } from '../i18n';
import { useAdminPath } from '../paths';
import { useAdminScope } from '../scope';
import { Loaded } from '../shell/Loaded';
import { BookingState } from './BookingState';
import { adminBookingQuery, refreshBookings } from './queries';

/** One booking in full beside the results, with "Cancel with refund" while it can be. */
export function BookingDetail({ id, ref }: { id: string; ref?: Ref<HTMLElement> }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const booking = useQuery(adminBookingQuery(id, lang));
  return (
    <aside
      ref={ref}
      aria-label={t('bookings.detail')}
      className="min-w-0 scroll-mt-20 rounded-card border border-border bg-surface p-5 sm:p-6 xl:sticky xl:top-20"
    >
      {isNotFound(booking.error) ? (
        <p className="text-muted">{t('bookings.notFound')}</p>
      ) : (
        <Loaded query={booking}>{(data) => <Facts booking={data} />}</Loaded>
      )}
    </aside>
  );
}

function Facts({ booking }: { booking: AdminBooking }) {
  const { t } = useAdminT();
  const { t: siteT } = useTranslation();
  const lang = useLocale();
  const path = useAdminPath();
  const { isSuper } = useAdminScope();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const total = formatPrice(booking.totalTnd, lang);
  const card = booking.payment
    ? siteT('code.card', {
        brand: BRAND_NAMES[booking.payment.brand],
        last4: booking.payment.last4,
      })
    : null;
  const customer = booking.customer.email === '—' ? null : booking.customer.name;
  const types = [...new Set(booking.seats.map((seat) => seat.type))];

  const cancel = async () => {
    setCancelling(true);
    try {
      const saved = await apiRequest(cancelAdminBooking, {
        params: { id: booking.id },
        language: lang,
      });
      queryClient.setQueryData(adminBookingQuery(booking.id, lang).queryKey, saved);
      toast(
        card
          ? t('bookings.cancelled', { reference: booking.reference, total, card })
          : t('bookings.cancelledPlain', { reference: booking.reference, total }),
        { tone: 'success' },
      );
      // The detail is already up to date; the lists, totals and audit log follow.
      void refreshBookings(queryClient);
    } catch (error) {
      toast(
        error instanceof ApiError && error.code === 'CANCELLATION_CLOSED'
          ? t('bookings.cancelClosed')
          : t(failure(error, {}), { ns: 'translation' }),
        { tone: 'danger' },
      );
      await queryClient.invalidateQueries({
        queryKey: adminBookingQuery(booking.id, lang).queryKey,
      });
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-caption text-muted">{t('bookings.booking')}</p>
          <h2 className="font-heading text-h3 font-semibold tabular-nums">
            <bdi>{booking.reference}</bdi>
          </h2>
        </div>
        <BookingState status={booking.status} />
      </div>
      <dl className="grid grid-cols-[minmax(5rem,auto)_1fr] gap-x-4 gap-y-3 text-small">
        <dt className="text-muted">{t('bookings.customer')}</dt>
        <dd className="min-w-0 break-words">
          {booking.customer.name}
          <span className="block text-muted">
            <bdi>{booking.customer.email}</bdi>
          </span>
        </dd>
        <dt className="text-muted">{t('bookings.showtime')}</dt>
        <dd className="min-w-0">
          <Link
            to={path(`showtimes/${booking.showtimeId}`)}
            className="font-medium underline decoration-border-strong underline-offset-4 hover:decoration-current"
          >
            {booking.film.title}
          </Link>
          <span className="block text-muted tabular-nums">
            {[
              ...(isSuper ? [booking.cinema.name] : []),
              booking.screen.name,
              formatDayTime(booking.startsAt, lang, true),
              booking.format,
            ].join(' · ')}
          </span>
        </dd>
        <dt className="text-muted">{t('bookings.seats')}</dt>
        <dd>
          {types.map((type) => (
            <span key={type} className="block">
              {seatNames(booking.seats.filter((seat) => seat.type === type))} ·{' '}
              {siteT(`seats.type.${type}`)}
            </span>
          ))}
        </dd>
        <dt className="text-muted">{t('bookings.total')}</dt>
        <dd className="tabular-nums">{total}</dd>
        <dt className="text-muted">{t('bookings.payment')}</dt>
        <dd className="tabular-nums">
          {booking.payment && card
            ? booking.payment.refundedAt
              ? t('bookings.refundedWith', {
                  card,
                  when: formatDayTime(booking.payment.refundedAt, lang),
                })
              : t('bookings.paidWith', {
                  card,
                  when: formatDayTime(booking.payment.paidAt, lang),
                })
            : '—'}
        </dd>
        <dt className="text-muted">{t('bookings.entry')}</dt>
        <dd className="tabular-nums">{entryOf(booking, lang, t)}</dd>
      </dl>
      {booking.canCancel && (
        <Button
          variant="danger"
          loading={cancelling}
          onClick={() => {
            setConfirming(true);
          }}
          className="justify-self-start"
        >
          {t('bookings.cancel')}
        </Button>
      )}
      <p className="border-t border-border pt-4 text-caption text-muted">
        {noteOf(booking, lang, t)}
      </p>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('bookings.cancelTitle', { reference: booking.reference, total })}
        description={
          card && customer
            ? t('bookings.cancelBody', { card, name: customer })
            : t('bookings.cancelBodyPlain')
        }
        destructive
        confirmLabel={t('bookings.cancelConfirm')}
        cancelLabel={t('bookings.keep')}
        onConfirm={() => {
          void cancel();
        }}
      />
    </div>
  );
}

type Translate = TFunction<'admin'>;

/** Whether they came in: not yet, when and through whom, or nothing for a cancelled booking. */
function entryOf(booking: AdminBooking, lang: Locale, t: Translate) {
  if (booking.status === 'cancelled') return '—';
  if (!booking.checkedInAt) return t('bookings.notCheckedIn');
  const when = formatDayTime(booking.checkedInAt, lang);
  return booking.checkedInBy
    ? t('bookings.checkedInBy', { when, name: booking.checkedInBy })
    : t('bookings.checkedIn', { when });
}

/** Why it can or can't be cancelled, or who cancelled it and when. */
function noteOf(booking: AdminBooking, lang: Locale, t: Translate) {
  if (booking.status === 'checked_in') return t('bookings.noteUsed');
  if (booking.status === 'confirmed') {
    return t(booking.canCancel ? 'bookings.noteOpen' : 'bookings.noteStarted');
  }
  const when = booking.cancelledAt ? formatDayTime(booking.cancelledAt, lang) : '—';
  const name = booking.cancelledBy ?? t('bookings.someone');
  if (booking.cancelReason === 'admin') return t('bookings.noteByStaff', { name, when });
  if (booking.cancelReason === 'showtime_cancelled') {
    return t('bookings.noteWithShowtime', { name, when });
  }
  return t('bookings.noteByCustomer', { when });
}

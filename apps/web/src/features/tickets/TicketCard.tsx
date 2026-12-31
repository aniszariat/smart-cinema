import type { Booking, BookingSeat } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { Badge } from '../../components/Badge';
import { Card } from '../../components/Card';
import { cx } from '../../components/cx';
import { Icon } from '../../components/Icon';
import { formatNumber, formatPrice, formatTime } from '../../lib/format';
import { seatNames } from '../booking/useSeatHold';
import { showtimeWhen } from '../booking/when';
import { AgeBadge } from '../browse/AgeBadge';
import { Poster } from '../browse/Poster';
import { versionLabels } from '../browse/versions';
import { QrCode } from './QrCode';

/**
 * The e-ticket (docs/01 T-01, docs/06 §9): the QR code door staff scan, the booking reference and
 * the booking's details. A cancelled ticket shows no code; a past one shows it dimmed with when it
 * was used.
 */
export function TicketCard({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const { showtime } = booking;
  const version = versionLabels(showtime, t);
  return (
    <Card asChild className="grid gap-5 p-5 sm:p-6">
      <article aria-labelledby={`ticket-${booking.id}`}>
        <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-3.5">
          <Poster film={showtime.film} eager />
          <div className="grid gap-1.5">
            <h2 id={`ticket-${booking.id}`} className="font-body text-h3">
              {showtime.film.title}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <AgeBadge age={showtime.film.ageRating} />
              <Badge variant="solid">{showtime.format}</Badge>
              <Badge title={version.long}>{version.short}</Badge>
            </div>
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start sm:gap-6">
          <div className="grid content-start justify-items-center gap-2.5 border-b border-dashed border-border-strong pb-5 text-center sm:border-e sm:border-b-0 sm:pe-6 sm:pb-0">
            <TicketCode booking={booking} />
            <p className="grid gap-0.5">
              <span className="text-small text-muted">{t('ticket.reference')}</span>
              <strong dir="ltr" className="font-display text-h3 tracking-[0.06em]">
                {booking.reference}
              </strong>
            </p>
            {booking.upcoming && (
              <p className="inline-flex items-center gap-1.5 text-small text-muted">
                <Icon name="sun" size={16} />
                <span>{t('ticket.bright')}</span>
              </p>
            )}
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 [&>dd]:text-end">
            <dt className="text-muted">{t('checkout.cinema')}</dt>
            <dd>{showtime.cinema.name}</dd>
            <dt className="text-muted">{t('checkout.screen')}</dt>
            <dd>{showtime.screen.name}</dd>
            <dt className="text-muted">{t('checkout.when')}</dt>
            <dd className="num">{showtimeWhen(showtime.startsAt, lang)}</dd>
            <dt className="text-muted">{t('checkout.seats')}</dt>
            <dd className="grid gap-1">
              {seatGroups(booking.seats).map((group) => (
                <span key={group.type}>
                  {seatNames(group.seats)} · {t(`seats.type.${group.type}`)}
                </span>
              ))}
            </dd>
            <dt className="text-muted">{t('ticket.people')}</dt>
            <dd>
              {t('ticket.peopleCount', {
                count: booking.peopleCount,
                n: formatNumber(booking.peopleCount, lang),
              })}
            </dd>
            <dt className="text-muted">{t('ticket.paid')}</dt>
            <dd className="num">{formatPrice(booking.totalTnd, lang)}</dd>
          </dl>
        </div>
      </article>
    </Card>
  );
}

const tileClass = 'w-[min(14.5rem,100%)] rounded-card bg-white p-3.5 ring-1 ring-black/10';

function TicketCode({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const lang = useLocale();
  if (booking.status !== 'confirmed') {
    return (
      <div className="grid aspect-square w-[min(14.5rem,100%)] content-center justify-items-center gap-2 rounded-card border border-dashed border-border-strong p-4 text-center text-muted">
        <Icon name="x-circle" size={32} className="text-danger" />
        <strong>{t('ticket.void')}</strong>
      </div>
    );
  }
  const code = (
    <div className={cx(tileClass, !booking.upcoming && 'opacity-35')}>
      <QrCode
        value={booking.ticketCode}
        label={t('ticket.qr', { ref: booking.reference })}
        className="h-auto w-full"
      />
    </div>
  );
  if (booking.upcoming) return code;
  return (
    <>
      {code}
      <p className="inline-flex items-center gap-1.5 font-medium">
        {booking.checkedInAt ? (
          <>
            <Icon name="check" size={16} className="text-success" />
            <span>{t('ticket.used', { time: formatTime(booking.checkedInAt, lang) })}</span>
          </>
        ) : (
          t('ticket.ended')
        )}
      </p>
    </>
  );
}

/** Seats of one type together: "F7, F8 · Standard". */
function seatGroups(seats: BookingSeat[]) {
  const groups = new Map<BookingSeat['type'], BookingSeat[]>();
  for (const seat of seats) groups.set(seat.type, [...(groups.get(seat.type) ?? []), seat]);
  return [...groups].map(([type, list]) => ({ type, seats: list }));
}

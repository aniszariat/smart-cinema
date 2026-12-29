import { tunisToday, type Booking } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { formatTime } from '../../lib/format';
import { showtimeWhen } from '../booking/when';

/**
 * The 3-hour rule in words (docs/01 BR-04): "Free cancellation until 16:00.", with the day when the
 * limit falls on the day before; null for a booking that isn't upcoming and confirmed.
 */
export function useCancelRule(booking: Booking): string | null {
  const { t } = useTranslation();
  const lang = useLocale();
  if (booking.status !== 'confirmed' || booking.checkedInAt || !booking.upcoming) return null;
  if (!booking.canCancel) return t('ticket.cancelClosed');
  const sameDay =
    tunisToday(new Date(booking.cancelUntil)) === tunisToday(new Date(booking.showtime.startsAt));
  const time = sameDay
    ? formatTime(booking.cancelUntil, lang)
    : showtimeWhen(booking.cancelUntil, lang);
  return t('ticket.cancelUntil', { time });
}

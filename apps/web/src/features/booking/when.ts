import { tunisToday, type Locale } from '@smart-cinema/shared';

import { formatDay, formatTime } from '../../lib/format';

/** "Sunday 28 December · 17:00": a showtime's day and time in Africa/Tunis. */
export function showtimeWhen(startsAt: string, locale: Locale): string {
  const day = formatDay(tunisToday(new Date(startsAt)), locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return `${day} · ${formatTime(startsAt, locale)}`;
}

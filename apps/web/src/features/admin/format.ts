import { addDays, tunisToday, type Locale } from '@smart-cinema/shared';

import { formatDay, formatNumber, formatTime } from '../../lib/format';

/** A share between 0 and 1 as a percentage: "41%", "37.9 %". */
export function formatPercent(share: number, locale: Locale, fractionDigits = 0): string {
  return formatNumber(share, locale, {
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/** A day in full, for a page's context line: "Wednesday 30 December 2026". */
export function formatLongDate(date: string, locale: Locale): string {
  return formatDay(date, locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** An average score out of 5 with one decimal: "4.2", "4,2". */
export function formatScore(score: number, locale: Locale): string {
  return formatNumber(score, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** A moment in Africa/Tunis, such as a showtime: "30 Dec 18:30", or "Wed 30 Dec 18:30". */
export function formatDayTime(iso: string, locale: Locale, weekday = false): string {
  const day = formatDay(tunisToday(new Date(iso)), locale, {
    ...(weekday ? { weekday: 'short' } : {}),
    day: 'numeric',
    month: 'short',
  });
  return `${day} ${formatTime(iso, locale)}`;
}

type Translate = (key: string, options: Record<string, unknown>) => string;

/**
 * When something happened, in Africa/Tunis: "Today 10:05", "Yesterday 17:02", then "28 Dec 18:40",
 * with the year when it isn't this year's. `t` is the back office's.
 */
export function formatMoment(iso: string, now: Date, locale: Locale, t: Translate): string {
  const day = tunisToday(new Date(iso));
  const today = tunisToday(now);
  const time = formatTime(iso, locale);
  if (day === today) return t('moment.today', { time });
  if (day === addDays(today, -1)) return t('moment.yesterday', { time });
  const date = formatDay(day, locale, {
    day: 'numeric',
    month: 'short',
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  });
  return `${date} ${time}`;
}

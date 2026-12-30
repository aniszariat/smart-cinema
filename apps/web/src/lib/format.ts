import { dateAtNoon, TIME_ZONE, tunisToday, type Locale } from '@smart-cinema/shared';

import i18n from '../i18n';

/**
 * Formatting helpers (docs/06 §7): Africa/Tunis time on a 24-hour clock, whole TND prices and
 * Latin digits in every language (BR-17), with each language's own separators.
 */
const INTL_LOCALE: Record<Locale, string> = {
  fr: 'fr-TN',
  ar: 'ar-TN',
  en: 'en-GB',
  de: 'de-DE',
};

export function formatNumber(
  value: number,
  locale: Locale,
  options: Intl.NumberFormatOptions = {},
): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale], {
    numberingSystem: 'latn',
    ...options,
  }).format(value);
}

/** A whole-dinar price: "24 DT", "24 د.ت", "24 TND", with a non-breaking space. */
export function formatPrice(tnd: number, locale: Locale): string {
  const amount = formatNumber(tnd, locale, { maximumFractionDigits: 0 });
  return i18n.t('price.amount', { amount, lng: locale }).replace(' ', '\u00A0');
}

/** Time of day in Africa/Tunis on a 24-hour clock: "21:30". */
export function formatTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    numberingSystem: 'latn',
  }).format(new Date(iso));
}

/** A calendar day (YYYY-MM-DD), for example "Wed 30 Dec" or "30 December". */
export function formatDay(
  date: string,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' },
): string {
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    ...options,
    timeZone: 'UTC',
    numberingSystem: 'latn',
  }).format(dateAtNoon(date));
}

/** "Today", "Tomorrow", or the weekday: the first line of a date chip. */
export function formatWeekday(date: string, today: string, locale: Locale): string {
  if (date === today) return i18n.t('common.today', { lng: locale });
  if (dateAtNoon(date).getTime() - dateAtNoon(today).getTime() === 86_400_000) {
    return i18n.t('common.tomorrow', { lng: locale });
  }
  return formatDay(date, locale, { weekday: 'short' });
}

/** A day in a menu: "Today 30 Dec", "Fri 1 Jan". */
export function formatDayOption(date: string, today: string, locale: Locale): string {
  const short = formatDay(date, locale, { day: 'numeric', month: 'short' });
  return `${formatWeekday(date, today, locale)} ${short}`;
}

/**
 * How long ago something happened: "now", "5 minutes ago", "1 hour ago", then "yesterday" or
 * "3 days ago" by calendar day in Africa/Tunis, and the day itself after a week.
 */
export function formatTimeAgo(iso: string, now: Date, locale: Locale): string {
  const then = new Date(iso);
  const words = new Intl.RelativeTimeFormat(`${INTL_LOCALE[locale]}-u-nu-latn`, {
    numeric: 'auto',
  });
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (minutes < 1) return words.format(0, 'second');
  if (minutes < 60) return words.format(-minutes, 'minute');
  const days = Math.round(
    (dateAtNoon(tunisToday(now)).getTime() - dateAtNoon(tunisToday(then)).getTime()) / 86_400_000,
  );
  if (days === 0) return words.format(-Math.floor(minutes / 60), 'hour');
  if (days < 7) return words.format(-days, 'day');
  return formatDay(tunisToday(then), locale, { day: 'numeric', month: 'short' });
}

/** A film's length: "2 h 46 min". */
export function formatRuntime(minutes: number, locale: Locale): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0
    ? i18n.t('runtime.minutes', { m, lng: locale })
    : i18n.t('runtime.hours', { h, m, lng: locale });
}

/** Names in a sentence: "Action, Adventure and Drama", with each language's own words. */
export function formatList(items: readonly string[], locale: Locale): string {
  return new Intl.ListFormat(INTL_LOCALE[locale], { type: 'conjunction' }).format(items);
}

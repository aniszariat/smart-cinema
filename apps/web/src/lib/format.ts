import { TIME_ZONE, type Locale } from '@smart-cinema/shared';

/**
 * Time of day in Africa/Tunis on a 24-hour clock, with Latin digits in every language (BR-17).
 * F1 adds dates, prices and durations next to it.
 */
export function formatTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    numberingSystem: 'latn',
  }).format(new Date(iso));
}

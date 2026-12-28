import { TIME_ZONE, type Locale } from '@smart-cinema/shared';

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

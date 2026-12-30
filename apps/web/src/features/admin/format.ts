import type { Locale } from '@smart-cinema/shared';

import { formatDay, formatNumber } from '../../lib/format';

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

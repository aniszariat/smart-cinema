import { describe, expect, it } from 'vitest';

import { formatNumber, formatPrice, formatTime } from './format';

describe('formatting', () => {
  it('writes prices in whole dinars with Latin digits in every language', () => {
    expect(formatPrice(24, 'fr')).toBe('24\u00A0DT');
    expect(formatPrice(24, 'ar')).toBe('24\u00A0د.ت');
    expect(formatPrice(24, 'en')).toBe('24\u00A0TND');
    expect(formatPrice(1200, 'de')).toBe('1.200\u00A0TND');
  });

  it('keeps Latin digits in Arabic', () => {
    expect(formatNumber(4.6, 'ar', { minimumFractionDigits: 1 })).toMatch(/^4[.,٫]6$/);
    expect(formatNumber(2345, 'ar')).not.toMatch(/[٠-٩]/);
  });

  it('shows times in Tunis on a 24-hour clock', () => {
    // 20:30 UTC is 21:30 in Tunis (UTC+1, no daylight saving time).
    for (const locale of ['fr', 'ar', 'en', 'de'] as const) {
      expect(formatTime('2027-01-13T20:30:00Z', locale)).toBe('21:30');
    }
  });
});

import { describe, expect, it } from 'vitest';

import { formatNumber, formatPrice, formatTime, formatTimeAgo } from './format';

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

  it('says how long ago, by calendar day in Tunis after the first hours', () => {
    const now = new Date('2026-12-30T15:00:00Z'); // 16:00 in Tunis
    expect(formatTimeAgo('2026-12-30T14:59:40Z', now, 'en')).toBe('now');
    expect(formatTimeAgo('2026-12-30T14:15:00Z', now, 'en')).toBe('45 minutes ago');
    expect(formatTimeAgo('2026-12-30T12:00:00Z', now, 'en')).toBe('3 hours ago');
    // 23:30 in Tunis the day before: yesterday, though under 24 hours ago.
    expect(formatTimeAgo('2026-12-29T22:30:00Z', now, 'en')).toBe('yesterday');
    expect(formatTimeAgo('2026-12-27T10:00:00Z', now, 'en')).toBe('3 days ago');
    expect(formatTimeAgo('2026-12-20T10:00:00Z', now, 'en')).toBe('20 Dec');
    expect(formatTimeAgo('2026-12-30T12:00:00Z', now, 'ar')).not.toMatch(/[٠-٩]/);
  });
});

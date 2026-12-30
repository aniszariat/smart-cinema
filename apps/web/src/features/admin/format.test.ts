import { describe, expect, it } from 'vitest';

import i18n from '../../i18n';
import { formatDayTime, formatMoment } from './format';
import { ADMIN_NS } from './i18n';

const t = i18n.getFixedT('en', ADMIN_NS);
// 30 December 2026, 12:00 in Tunis (UTC+1).
const now = new Date('2026-12-30T11:00:00.000Z');

describe('back-office dates', () => {
  it('says today and yesterday, then the day, with the year when it differs', () => {
    expect(formatMoment('2026-12-30T09:05:00.000Z', now, 'en', t)).toBe('Today 10:05');
    // 23:30 UTC on the 29th is already the 30th in Tunis.
    expect(formatMoment('2026-12-29T23:30:00.000Z', now, 'en', t)).toBe('Today 00:30');
    expect(formatMoment('2026-12-29T16:02:00.000Z', now, 'en', t)).toBe('Yesterday 17:02');
    expect(formatMoment('2026-12-28T17:40:00.000Z', now, 'en', t)).toBe('28 Dec 18:40');
    expect(formatMoment('2025-11-02T20:40:00.000Z', now, 'en', t)).toBe('2 Nov 2025 21:40');
  });

  it('writes a showtime with or without its weekday', () => {
    expect(formatDayTime('2026-12-30T17:30:00.000Z', 'en')).toBe('30 Dec 18:30');
    expect(formatDayTime('2026-12-30T17:30:00.000Z', 'en', true)).toBe('Wed 30 Dec 18:30');
  });
});

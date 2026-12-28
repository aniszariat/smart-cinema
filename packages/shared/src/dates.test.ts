import { describe, expect, it } from 'vitest';

import { addDays, dateAtNoon, tunisToday, upcomingDays } from './dates';
import { normalizeForSearch } from './text';

describe('Tunis days', () => {
  it('counts the day in Africa/Tunis, an hour ahead of UTC', () => {
    expect(tunisToday(new Date('2026-12-28T22:59:00Z'))).toBe('2026-12-28');
    expect(tunisToday(new Date('2026-12-28T23:00:00Z'))).toBe('2026-12-29');
  });

  it('adds days across months and years', () => {
    expect(addDays('2026-12-28', 4)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('lists today and the 13 days after it', () => {
    const days = upcomingDays(new Date('2026-12-28T10:00:00Z'));
    expect(days).toHaveLength(14);
    expect(days[0]).toBe('2026-12-28');
    expect(days[13]).toBe('2027-01-10');
  });

  it('rejects anything that is not YYYY-MM-DD', () => {
    expect(() => addDays('28/12/2026', 1)).toThrow();
    expect(dateAtNoon('2026-12-28').toISOString()).toBe('2026-12-28T12:00:00.000Z');
  });
});

describe('normalizeForSearch', () => {
  it('ignores case, accents and Arabic vowel marks', () => {
    expect(normalizeForSearch('Pathé SOUSSE')).toBe('pathe sousse');
    expect(normalizeForSearch('Ciné Jamil')).toBe(normalizeForSearch('cine jamil'));
    expect(normalizeForSearch('سِينَمَا')).toBe('سينما');
  });
});

import { describe, expect, it } from 'vitest';

import { periodError, quickRange } from './period';

describe('report periods', () => {
  it('offers the last 7 days, this month so far and the whole of last month', () => {
    expect(quickRange('last7', '2026-12-30')).toEqual({ from: '2026-12-24', to: '2026-12-30' });
    expect(quickRange('thisMonth', '2026-12-30')).toEqual({ from: '2026-12-01', to: '2026-12-30' });
    expect(quickRange('lastMonth', '2026-12-30')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(quickRange('lastMonth', '2027-01-01')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(quickRange('lastMonth', '2028-03-15')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('refuses periods the API refuses', () => {
    expect(periodError({ from: '2026-12-01', to: '2026-12-30' })).toBeNull();
    expect(periodError({ from: '2026-12-30', to: '2026-12-30' })).toBeNull();
    expect(periodError({ from: '', to: '2026-12-30' })).toBe('missing');
    expect(periodError({ from: '2026-12-30', to: '2026-12-01' })).toBe('order');
    expect(periodError({ from: '2026-01-01', to: '2027-01-02' })).toBe('tooLong');
    expect(periodError({ from: '2026-01-01', to: '2027-01-01' })).toBeNull(); // 366 days
  });
});

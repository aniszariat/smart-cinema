import { describe, expect, it } from 'vitest';

import { dayFigures, percentChange, pointChange, scoreChange } from './figures';

describe('dashboard comparisons', () => {
  it('compares revenue and tickets in whole percent, and never with nothing', () => {
    expect(percentChange(61_480, 36_020)).toEqual({ trend: 'up', amount: 71 });
    expect(percentChange(900, 1000)).toEqual({ trend: 'down', amount: 10 });
    expect(percentChange(1002, 1000)).toEqual({ trend: 'same', amount: 0 });
    expect(percentChange(500, 0)).toEqual({ trend: 'none', amount: 0 });
  });

  it('compares occupancy in points and scores in tenths', () => {
    expect(pointChange(0.41, 0.32)).toEqual({ trend: 'up', amount: 9 });
    expect(pointChange(0.3, null)).toEqual({ trend: 'none', amount: 0 });
    expect(scoreChange(4.17, 4.26)).toEqual({ trend: 'down', amount: 0.1 });
    expect(scoreChange(4.2, 4.24)).toEqual({ trend: 'same', amount: 0 });
  });

  it('reads today, a week ago and both weeks from 14 days of revenue', () => {
    const byDay = Array.from({ length: 14 }, (_, i) => ({
      date: `2026-12-${String(17 + i).padStart(2, '0')}`,
      tickets: i + 1,
      revenueTnd: (i + 1) * 100,
    }));
    const figures = dayFigures({ byDay }, '2026-12-30');
    expect(figures.today).toEqual({ date: '2026-12-30', tickets: 14, revenueTnd: 1400 });
    expect(figures.weekAgo).toEqual({ date: '2026-12-23', tickets: 7, revenueTnd: 700 });
    expect(figures.last7).toBe(800 + 900 + 1000 + 1100 + 1200 + 1300 + 1400);
    expect(figures.previous7).toBe(100 + 200 + 300 + 400 + 500 + 600 + 700);
  });
});

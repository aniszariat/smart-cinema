import { addDays, type RevenueReport } from '@smart-cinema/shared';

import type { Trend } from '../charts/StatCard';

/** How a figure compares with an earlier one, rounded the way it's written. */
export interface Change {
  trend: Trend;
  /** The size of the change: whole percent, whole points, or tenths of a score. */
  amount: number;
}

const NONE: Change = { trend: 'none', amount: 0 };

function change(difference: number): Change {
  if (difference === 0) return { trend: 'same', amount: 0 };
  return { trend: difference > 0 ? 'up' : 'down', amount: Math.abs(difference) };
}

/** Revenue and tickets: a whole percentage of the earlier figure; nothing to compare with zero. */
export function percentChange(current: number, previous: number): Change {
  if (previous <= 0) return NONE;
  return change(Math.round(((current - previous) / previous) * 100));
}

/** Occupancy (shares from 0 to 1): the difference in whole percentage points. */
export function pointChange(current: number | null, previous: number | null): Change {
  if (current === null || previous === null) return NONE;
  return change(Math.round(current * 100) - Math.round(previous * 100));
}

/** Feedback scores out of 5: the difference in tenths, as the scores are written. */
export function scoreChange(current: number | null, previous: number | null): Change {
  if (current === null || previous === null) return NONE;
  return change((Math.round(current * 10) - Math.round(previous * 10)) / 10);
}

/** The figures of the dashboard's key cards, from a revenue report of the last 14 days. */
export function dayFigures(report: Pick<RevenueReport, 'byDay'>, today: string) {
  const day = (date: string) =>
    report.byDay.find((row) => row.date === date) ?? { date, tickets: 0, revenueTnd: 0 };
  const sum = (from: string, to: string) =>
    report.byDay
      .filter((row) => row.date >= from && row.date <= to)
      .reduce((total, row) => total + row.revenueTnd, 0);
  const weekAgo = addDays(today, -7);
  return {
    today: day(today),
    weekAgo: day(weekAgo),
    last7: sum(addDays(today, -6), today),
    previous7: sum(addDays(today, -13), weekAgo),
  };
}

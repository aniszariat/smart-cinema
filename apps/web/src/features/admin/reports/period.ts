import { addDays, REPORT_MAX_DAYS } from '@smart-cinema/shared';

/** A report's days, both included (YYYY-MM-DD in Africa/Tunis). */
export interface Period {
  from: string;
  to: string;
}

export const QUICK_RANGES = ['last7', 'thisMonth', 'lastMonth'] as const;
export type QuickRange = (typeof QUICK_RANGES)[number];

const firstOfMonth = (date: string) => `${date.slice(0, 8)}01`;

/** "Last 7 days" ends today; "This month" runs from the 1st to today; "Last month" is whole. */
export function quickRange(range: QuickRange, today: string): Period {
  switch (range) {
    case 'last7':
      return { from: addDays(today, -6), to: today };
    case 'thisMonth':
      return { from: firstOfMonth(today), to: today };
    case 'lastMonth': {
      const to = addDays(firstOfMonth(today), -1);
      return { from: firstOfMonth(to), to };
    }
  }
}

export type PeriodError = 'missing' | 'order' | 'tooLong';

/** Why a period can't be asked for, as the API would refuse it (at most a year, in order). */
export function periodError({ from, to }: Period): PeriodError | null {
  const valid = (date: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date));
  if (!valid(from) || !valid(to)) return 'missing';
  if (to < from) return 'order';
  if ((Date.parse(to) - Date.parse(from)) / 86_400_000 >= REPORT_MAX_DAYS) return 'tooLong';
  return null;
}

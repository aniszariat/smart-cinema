import { useState, type KeyboardEvent } from 'react';

import { useLocale } from '../../../app/language';
import { cx } from '../../../components/cx';
import { formatDay, formatNumber } from '../../../lib/format';
import { useAdminT } from '../i18n';
import { axisTop } from './scale';

export interface DayValue {
  /** YYYY-MM-DD in Africa/Tunis. */
  date: string;
  value: number;
}

const STEPS = 4;

/**
 * One column per day, oldest first. Time runs left to right in every language (docs/06 §7), so the
 * plot is `dir="ltr"`. Pointing at a column, or focusing the chart and using the arrow keys, shows
 * the day's exact value; each column also carries it as text for screen readers.
 */
export function DayColumns({
  days,
  today,
  format,
  label,
}: {
  days: readonly DayValue[];
  today: string;
  /** The exact value, as the tooltip and screen readers say it: "31,240 TND". */
  format: (value: number) => string;
  /** Names the chart. */
  label: string;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const [active, setActive] = useState<number | null>(null);
  const top = axisTop(Math.max(0, ...days.map((d) => d.value)), STEPS);
  const ticks = Array.from({ length: STEPS + 1 }, (_, i) => (top / STEPS) * (STEPS - i));
  const tip = (day: DayValue) =>
    t('chart.dayValue', {
      day: formatDay(day.date, lang, { weekday: 'short', day: 'numeric', month: 'short' }),
      value: format(day.value),
    });

  const move = (event: KeyboardEvent) => {
    const last = days.length - 1;
    const next =
      event.key === 'ArrowLeft'
        ? Math.max((active ?? last) - 1, 0)
        : event.key === 'ArrowRight'
          ? Math.min((active ?? last) + 1, last)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    setActive(next);
  };

  return (
    <div dir="ltr" className="flex gap-2">
      <div
        aria-hidden="true"
        className="flex h-50 flex-none flex-col justify-between text-end text-caption whitespace-nowrap text-muted tabular-nums"
      >
        {ticks.map((tick, i) => (
          <span key={tick} className={cx(i === 0 && '-mt-2', i === STEPS && '-mb-2')}>
            {formatNumber(tick, lang, { notation: 'compact', maximumFractionDigits: 1 })}
          </span>
        ))}
      </div>
      <div className="grid min-w-0 flex-1 gap-1.5">
        <div
          role="group"
          aria-label={label}
          tabIndex={0}
          onKeyDown={move}
          onFocus={() => {
            setActive((current) => current ?? days.length - 1);
          }}
          onBlur={() => {
            setActive(null);
          }}
          onMouseLeave={() => {
            setActive(null);
          }}
          className="relative flex h-50 items-end gap-0.5 border-b border-border-strong sm:gap-1.5"
          style={{
            backgroundImage: 'linear-gradient(var(--color-border) 1px, transparent 1px)',
            backgroundSize: `100% ${100 / STEPS}%`,
          }}
        >
          {days.map((day, i) => (
            <span
              key={day.date}
              onMouseEnter={() => {
                setActive(i);
              }}
              className="relative flex h-full flex-1 items-end"
            >
              <span
                className={cx(
                  'block w-full rounded-t-[4px] transition-colors duration-120',
                  active === i ? 'bg-primary-hover' : 'bg-brand',
                )}
                style={{ height: `${(day.value / top) * 100}%` }}
              />
              <span className="sr-only">{tip(day)}</span>
            </span>
          ))}
          {active !== null && days[active] && (
            <span
              aria-hidden="true"
              dir="auto"
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-control border border-border bg-surface-raised px-2.5 py-1.5 text-caption font-medium whitespace-nowrap text-text shadow-raised"
              style={{
                left: `clamp(4rem, ${((active + 0.5) / days.length) * 100}%, calc(100% - 4rem))`,
              }}
            >
              {tip(days[active])}
            </span>
          )}
        </div>
        <div
          aria-hidden="true"
          className="flex gap-0.5 text-caption text-muted tabular-nums sm:gap-1.5"
        >
          {days.map((day, i) => (
            <span
              key={day.date}
              className={cx(
                'flex-1 text-center whitespace-nowrap',
                day.date === today && 'font-semibold text-text',
                // On phones, every other day is named, counting back from the last.
                (days.length - 1 - i) % 2 === 1 && 'max-sm:invisible',
              )}
            >
              {day.date === today
                ? t('chart.today')
                : formatDay(day.date, lang, { day: 'numeric' })}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

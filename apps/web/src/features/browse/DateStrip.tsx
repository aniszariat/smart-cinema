import { tunisToday } from '@smart-cinema/shared';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { cx } from '../../components/cx';
import { useLocale } from '../../app/language';
import { formatDay, formatWeekday } from '../../lib/format';

/**
 * The 14-day date strip (docs/06 §8). Days without showtimes stay pickable but look quieter, and the
 * page then says there is nothing that day.
 */
export function DateStrip({
  days,
  selected,
  available,
  onSelect,
}: {
  days: readonly string[];
  selected: string | null;
  available: readonly string[];
  onSelect: (date: string) => void;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const labelId = useId();
  const today = tunisToday();
  return (
    <div className="grid gap-1.5">
      <span id={labelId} className="text-small font-medium">
        {t('filters.date')}
      </span>
      <div role="group" aria-labelledby={labelId} className="scroll-row flex gap-2 pb-1.5">
        {days.map((day) => {
          const pressed = day === selected;
          const hasShows = available.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={pressed}
              onClick={() => {
                onSelect(day);
              }}
              className={cx(
                'grid min-h-14.5 min-w-16.5 flex-none cursor-pointer place-content-center gap-1 rounded-card border px-2.5 py-1.5 text-center',
                pressed
                  ? 'border-text bg-text text-bg'
                  : 'border-border-strong text-text hover:bg-hover',
              )}
            >
              <span
                className={cx('text-caption leading-none font-medium', !pressed && 'text-muted')}
              >
                {formatWeekday(day, today, lang)}
              </span>
              <span
                className={cx(
                  'num leading-none font-semibold',
                  !pressed && !hasShows && 'text-muted',
                )}
              >
                {formatDay(day, lang, { day: 'numeric', month: 'short' })}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

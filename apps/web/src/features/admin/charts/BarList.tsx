import { cx } from '../../../components/cx';

export interface Bar {
  key: string;
  label: string;
  value: number;
  /** The value as written at the end of the row: "139,100", "52% · 11,910". */
  display: string;
}

/**
 * Horizontal bars, one row each, named at the start and valued at the end (one series, so no
 * legend; the numbers are written out, so nothing depends on reading the bars). Bars grow from the
 * start edge and follow the reading direction.
 */
export function BarList({
  bars,
  shares = false,
  labelClass = 'w-[clamp(6rem,30%,9rem)]',
  valueClass = 'w-22',
  label,
}: {
  bars: readonly Bar[];
  /** Values are shares of a whole (0 to 1), drawn on a track; otherwise scaled to the largest. */
  shares?: boolean;
  labelClass?: string;
  valueClass?: string;
  /** Names the list for screen readers. */
  label: string;
}) {
  const max = shares ? 1 : Math.max(0, ...bars.map((bar) => bar.value));
  return (
    <ul aria-label={label} className="grid gap-3.5">
      {bars.map((bar) => {
        const width = max > 0 ? `${Math.max((bar.value / max) * 100, bar.value > 0 ? 1 : 0)}%` : 0;
        return (
          <li
            key={bar.key}
            title={`${bar.label}: ${bar.display}`}
            className="flex items-center gap-3 text-small"
          >
            <span className={cx('flex-none truncate', labelClass)}>{bar.label}</span>
            <span
              aria-hidden="true"
              className={cx('h-3 min-w-0 flex-1', shares && 'rounded-[4px] bg-hover')}
            >
              <span
                className={cx('block h-3 bg-brand', shares ? 'rounded-[4px]' : 'rounded-e-[4px]')}
                style={{ width }}
              />
            </span>
            <span className={cx('flex-none text-end tabular-nums', valueClass)}>{bar.display}</span>
          </li>
        );
      })}
    </ul>
  );
}

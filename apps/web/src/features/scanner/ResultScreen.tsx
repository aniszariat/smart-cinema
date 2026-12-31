import type { ScanResult } from '@smart-cinema/shared';
import { useEffect, useRef } from 'react';

import { useLocale } from '../../app/language';
import { cx } from '../../components/cx';
import { useMinute } from '../admin/showtimes/clock';
import { useScannerT } from './i18n';
import { describe, VIBRATION, type Tone } from './words';

const FILL: Record<Tone, { background: string; ink: string }> = {
  valid: { background: 'bg-scan-valid', ink: 'text-scan-valid' },
  used: { background: 'bg-scan-used', ink: 'text-scan-used' },
  refused: { background: 'bg-scan-refused', ink: 'text-scan-refused' },
};

/** A check mark, an exclamation mark or a cross, as in the approved result screens. */
const MARK: Record<Tone, string> = {
  valid: 'M5 12.5l4.5 4.5L19 7.5',
  used: 'M12 7v6M12 17h.01',
  refused: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
};

/** The viewfinder's corners with a line across: "scan". */
const SCAN_ICON =
  'M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10';

/**
 * A scan's answer over the whole screen (docs/06, door staff): green with a check mark for valid,
 * amber for already used, red with a cross for every other problem; a clear title, short details
 * and a vibration. "Scan the next ticket" has the focus, so the door keeps moving.
 */
export function ResultScreen({
  result,
  place,
  buzz,
  onNext,
  onLookup,
}: {
  result: ScanResult;
  /** The cinema, or "All cinemas" for a super admin. */
  place: string;
  /** Vibrate: a new answer, not the last one shown again. */
  buzz: boolean;
  onNext: () => void;
  onLookup: () => void;
}) {
  const { t } = useScannerT();
  const locale = useLocale();
  const now = new Date(useMinute());
  const shown = describe(result, { t, locale, now });
  const fill = FILL[shown.tone];
  const next = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    next.current?.focus();
    if (buzz && typeof navigator.vibrate === 'function') navigator.vibrate(VIBRATION[shown.tone]);
  }, [buzz, shown.tone]);

  return (
    <div className={cx('flex min-h-dvh flex-col px-5 pt-4 pb-7 text-white', fill.background)}>
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 text-small opacity-90">
          <span className="font-semibold">{t('title')}</span>
          <span className="truncate">{place}</span>
        </div>
        <div role="alert" className="flex flex-1 flex-col justify-center gap-5 py-6">
          <span
            aria-hidden="true"
            className={cx('grid size-26 place-items-center rounded-full bg-white', fill.ink)}
          >
            <svg
              viewBox="0 0 24 24"
              width={60}
              height={60}
              fill="none"
              stroke="currentColor"
              strokeWidth={2.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={MARK[shown.tone]} />
            </svg>
          </span>
          <h1 className="text-[2.75rem] leading-[calc(3.25rem*var(--lh))] font-semibold">
            {shown.title}
          </h1>
          <p className="text-[1.25rem] leading-[calc(1.75rem*var(--lh))] font-medium">
            {shown.lead}
          </p>
          {shown.rows.length > 0 && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 rounded-card bg-black/22 p-4">
              {shown.rows.map((row) => (
                <div key={row.label} className="contents">
                  <dt className="opacity-85">{row.label}</dt>
                  <dd className="num font-semibold">
                    {row.lines.map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <div className="grid gap-3">
          <button
            ref={next}
            type="button"
            onClick={onNext}
            className={cx(
              'flex min-h-15 cursor-pointer items-center justify-center gap-2.5 rounded-card bg-white px-4 text-[1.125rem] font-semibold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white',
              fill.ink,
            )}
          >
            <svg
              viewBox="0 0 24 24"
              width={22}
              height={22}
              fill="none"
              stroke="currentColor"
              strokeWidth={2.25}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={SCAN_ICON} />
            </svg>
            {t('result.next')}
          </button>
          <button
            type="button"
            onClick={onLookup}
            className="min-h-12 cursor-pointer font-medium text-white underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white"
          >
            {t('typeReference')}
          </button>
        </div>
      </div>
    </div>
  );
}

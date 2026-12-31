import type { AdminShowtime, PlannerCinema } from '@smart-cinema/shared';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';

import { cx } from '../../../components/cx';
import { useAdminT } from '../i18n';
import { useAdminPath } from '../paths';
import { clock, HOUR_PX, minutesInto, offsetPx } from './plan';

/** Width of the screen names at the start of each row, in px. */
/** The sticky screen column: the panel's start padding plus the screen name. */
const LABEL_PX = 112;

const hatch: CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(45deg, var(--color-border-strong) 0 2px, transparent 2px 6px)',
};

/** The new showtime being planned, drawn where it would go. */
export interface Ghost {
  screenId: string;
  start: number;
  end: number;
  clash: boolean;
}

/**
 * One cinema's day (docs/01 AD-06): a row per screen, each show from its start to its end with its
 * cleaning time hatched after it. Time runs left to right in every language (docs/06 §4).
 */
export function DayTimeline({
  cinema,
  showtimes,
  date,
  hours,
  now,
  ghost,
  named,
}: {
  cinema: PlannerCinema;
  showtimes: readonly AdminShowtime[];
  date: string;
  hours: { from: number; to: number };
  /** The time now, in minutes into the day, when the day is today. */
  now: number | null;
  ghost: Ghost | null;
  /** Several cinemas are shown: each timeline says whose it is. */
  named: boolean;
}) {
  const { t } = useAdminT();
  const path = useAdminPath();
  const hourCount = hours.to - hours.from;
  const trackWidth = hourCount * HOUR_PX;
  const headingId = `timeline-${cinema.id}`;

  return (
    <section
      aria-labelledby={named ? headingId : undefined}
      aria-label={named ? undefined : t('planner.timeline')}
      className="min-w-0 rounded-card border border-border bg-surface pt-3 pb-4"
    >
      {named && (
        <h2 id={headingId} className="px-4 pb-3 text-h3">
          {cinema.name}
        </h2>
      )}
      {cinema.screens.length === 0 ? (
        <p className="px-4 py-6 text-center text-muted">{t('planner.noScreens')}</p>
      ) : (
        <div dir="ltr" className="relative overflow-x-auto pe-4">
          <div className="relative" style={{ width: LABEL_PX + trackWidth }}>
            <div aria-hidden="true" className="flex h-7 text-caption text-muted tabular-nums">
              <span
                className="sticky start-0 z-10 shrink-0 bg-surface"
                style={{ width: LABEL_PX }}
              />
              {Array.from({ length: hourCount }, (_, index) => (
                <span
                  key={index}
                  className="shrink-0 border-s border-border ps-1"
                  style={{ width: HOUR_PX }}
                >
                  {clock((hours.from + index) * 60)}
                </span>
              ))}
            </div>
            {cinema.screens.map((screen) => (
              <div key={screen.id} className="flex h-16 border-t border-border">
                <div
                  className="sticky start-0 z-10 flex shrink-0 flex-col justify-center bg-surface ps-4 pe-2 text-small"
                  style={{ width: LABEL_PX }}
                >
                  <span dir="auto" className="truncate font-semibold">
                    {screen.name}
                  </span>
                  <span className="truncate text-caption text-muted">
                    {screen.layoutVersion === 0
                      ? t('planner.noLayout')
                      : screen.formats.join(' · ')}
                  </span>
                </div>
                <div
                  className="relative shrink-0"
                  style={{
                    width: trackWidth,
                    backgroundImage:
                      'linear-gradient(90deg, var(--color-border) 1px, transparent 1px)',
                    backgroundSize: `${String(HOUR_PX)}px 100%`,
                  }}
                >
                  {showtimes
                    .filter((showtime) => showtime.screen.id === screen.id)
                    .map((showtime) => (
                      <Show
                        key={showtime.id}
                        showtime={showtime}
                        date={date}
                        fromHour={hours.from}
                        to={path(`showtimes/${showtime.id}`)}
                      />
                    ))}
                  {ghost?.screenId === screen.id && (
                    <span
                      role="img"
                      aria-label={t(ghost.clash ? 'planner.ghostClash' : 'planner.ghostFree', {
                        screen: screen.name,
                        start: clock(ghost.start),
                        end: clock(ghost.end),
                      })}
                      className={cx(
                        'absolute inset-y-1 flex items-start overflow-hidden rounded-md border-2 border-dashed px-1.5 text-[0.6875rem] leading-[0.875rem] font-semibold',
                        ghost.clash
                          ? 'border-danger bg-danger/10 text-danger'
                          : 'border-success bg-success/10 text-success',
                      )}
                      style={{
                        insetInlineStart: offsetPx(ghost.start, hours.from),
                        width: ((ghost.end - ghost.start) / 60) * HOUR_PX,
                      }}
                    >
                      {t(ghost.clash ? 'planner.ghostClashShort' : 'planner.ghostShort')}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {now !== null && now >= hours.from * 60 && now <= hours.to * 60 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-6 bottom-0 z-[5] w-0.5 bg-brand"
                style={{ insetInlineStart: LABEL_PX + offsetPx(now, hours.from) }}
              >
                <span className="absolute -top-0.5 -start-[1.125rem] rounded-sm bg-brand px-1 text-[0.625rem] leading-[0.875rem] font-semibold text-white tabular-nums">
                  {clock(now)}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function Show({
  showtime,
  date,
  fromHour,
  to,
}: {
  showtime: AdminShowtime;
  date: string;
  fromHour: number;
  to: string;
}) {
  const { t } = useAdminT();
  const start = minutesInto(date, showtime.startsAt);
  const end = minutesInto(date, showtime.endsAt);
  const busyUntil = minutesInto(date, showtime.blockedUntil);
  const cancelled = showtime.status === 'cancelled';
  const range = `${clock(start)}–${clock(end)}`;
  const label = cancelled
    ? t('planner.showCancelled', {
        title: showtime.film.title,
        screen: showtime.screen.name,
        start: clock(start),
        end: clock(end),
      })
    : t('planner.show', {
        title: showtime.film.title,
        screen: showtime.screen.name,
        start: clock(start),
        end: clock(end),
        booked: showtime.bookedPeople,
        capacity: showtime.capacity,
      });
  return (
    <>
      <Link
        to={to}
        title={label}
        aria-label={label}
        className={cx(
          'absolute inset-y-2 flex flex-col justify-center overflow-hidden rounded-md border px-2 text-text hover:brightness-110',
          cancelled
            ? 'border-dashed border-border-strong bg-transparent text-muted line-through'
            : 'border-brand/70 bg-[color-mix(in_srgb,var(--color-brand)_24%,var(--color-surface))]',
        )}
        style={{
          insetInlineStart: offsetPx(start, fromHour),
          width: ((end - start) / 60) * HOUR_PX,
        }}
      >
        <span dir="auto" className="truncate text-caption font-semibold">
          {showtime.film.title}
        </span>
        <span className="truncate text-[0.6875rem] leading-[0.875rem] text-muted tabular-nums">
          {cancelled ? t('planner.rangeCancelled', { range }) : range}
        </span>
      </Link>
      {!cancelled && (
        <span
          aria-hidden="true"
          className="absolute inset-y-2 rounded-sm"
          style={{
            ...hatch,
            insetInlineStart: offsetPx(end, fromHour),
            width: ((busyUntil - end) / 60) * HOUR_PX,
          }}
        />
      )}
    </>
  );
}

/** What the timeline's marks mean; never colour alone. */
export function TimelineLegend() {
  const { t } = useAdminT();
  const swatch = 'inline-block h-3.5 w-6 shrink-0 rounded-sm';
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-caption text-muted">
      <li className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cx(
            swatch,
            'border border-brand/70 bg-[color-mix(in_srgb,var(--color-brand)_24%,var(--color-surface))]',
          )}
        />
        {t('planner.legend.show')}
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className={swatch} style={hatch} />
        {t('planner.legend.cleaning')}
      </li>
      <li className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cx(swatch, 'border border-dashed border-border-strong')}
        />
        {t('planner.legend.cancelled')}
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="inline-block h-3.5 w-0.5 bg-brand" />
        {t('planner.legend.now')}
      </li>
    </ul>
  );
}

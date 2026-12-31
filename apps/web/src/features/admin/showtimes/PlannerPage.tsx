import { addDays, tunisToday } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { useLocale } from '../../../app/language';
import { Button } from '../../../components/Button';
import { cx } from '../../../components/cx';
import { inputClass } from '../../../components/Field';
import { Icon } from '../../../components/Icon';
import { Skeleton } from '../../../components/Skeleton';
import { IconButton } from '../../../components/IconButton';
import { formatDay } from '../../../lib/format';
import { useAdminT } from '../i18n';
import { adminFilmChoicesQuery } from '../queries';
import { useAdminScope } from '../scope';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import { useMinute } from './clock';
import { DayTimeline, TimelineLegend } from './DayTimeline';
import { NewShowtimePanel } from './NewShowtimePanel';
import { axisHours, emptyDraft, minutesInto, previewOf, type ShowtimeDraft } from './plan';
import { plannerQuery } from './queries';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The showtime planner (docs/01 AD-06): one day of the cinemas in scope, a timeline per screen, and
 * the create form beside it. The day stays in the address.
 */
export function PlannerPage() {
  const { t } = useAdminT();
  const lang = useLocale();
  const { cinemaId } = useAdminScope();
  const [params, setParams] = useSearchParams();
  const now = useMinute();
  const today = tunisToday(new Date(now));
  const asked = params.get('date') ?? '';
  const date = DATE_PATTERN.test(asked) ? asked : today;
  const planner = useQuery(plannerQuery(lang, date, cinemaId));
  const films = useQuery(adminFilmChoicesQuery(lang)).data ?? [];
  const newButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ShowtimeDraft>(() => emptyDraft(date));

  const goTo = (next: string) => {
    // A showtime that doesn't repeat moves with the day; a repeat keeps its last day when it can.
    setDraft((current) => ({
      ...current,
      until: current.until > date && current.until > next ? current.until : next,
    }));
    setParams(
      (current) => {
        const copy = new URLSearchParams(current);
        if (next === today) copy.delete('date');
        else copy.set('date', next);
        return copy;
      },
      { replace: true },
    );
  };
  const close = () => {
    setOpen(false);
    newButton.current?.focus();
  };

  // The day asked for: the last day shown stays only for the create form while this one loads.
  const data = planner.isPlaceholderData ? undefined : planner.data;
  const runtime = films.find((film) => film.id === draft.filmId)?.runtimeMinutes;
  const preview =
    open && data ? previewOf(draft, date, data.cinemas, runtime, data.showtimes) : null;
  const spans = (data?.showtimes ?? []).map((s) => ({
    start: minutesInto(date, s.startsAt),
    busyUntil: minutesInto(date, s.blockedUntil),
  }));
  if (preview) spans.push({ start: preview.start, busyUntil: preview.busyUntil });
  const hours = axisHours(spans);
  const nowLine = date === today ? minutesInto(date, new Date(now).toISOString()) : null;

  const scheduled = data?.showtimes.filter((s) => s.status === 'scheduled').length ?? 0;
  const cancelled = (data?.showtimes.length ?? 0) - scheduled;
  const screenCount = data?.cinemas.reduce((sum, c) => sum + c.screens.length, 0) ?? 0;
  const minutes = new Set(
    data?.cinemas.map((c) => `${String(c.preshowMinutes)}/${String(c.cleaningMinutes)}`),
  );
  const [first] = data?.cinemas ?? [];
  const lead = !first
    ? undefined
    : minutes.size === 1
      ? t('planner.lead', { preshow: first.preshowMinutes, cleaning: first.cleaningMinutes })
      : t('planner.leadMixed');

  return (
    <AdminPage
      title={t('nav.showtimes')}
      lead={lead}
      actions={
        <Button
          ref={newButton}
          variant="primary"
          aria-expanded={open}
          onClick={() => {
            setOpen(true);
          }}
        >
          <Icon name="plus" size={18} />
          {t('planner.new')}
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <IconButton
          icon="chevron-start"
          variant="bordered"
          label={t('planner.previousDay')}
          onClick={() => {
            goTo(addDays(date, -1));
          }}
        />
        <span className="w-44 shrink-0">
          <input
            type="date"
            aria-label={t('planner.day')}
            className={inputClass}
            value={date}
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (DATE_PATTERN.test(value)) goTo(value);
            }}
          />
        </span>
        <IconButton
          icon="chevron-end"
          variant="bordered"
          label={t('planner.nextDay')}
          onClick={() => {
            goTo(addDays(date, 1));
          }}
        />
        {date !== today && (
          <Button
            variant="ghost"
            onClick={() => {
              goTo(today);
            }}
          >
            {t('planner.toToday')}
          </Button>
        )}
        <p className="ms-2 text-small" aria-live="polite">
          <span className="font-semibold">
            {formatDay(date, lang, { weekday: 'long', day: 'numeric', month: 'long' })}
            {date === today && ` · ${t('planner.today')}`}
          </span>
          {data && (
            <span className="text-muted">
              {' · '}
              {scheduled === 0 && cancelled === 0
                ? t('planner.noShows')
                : t(cancelled ? 'planner.summaryCancelled' : 'planner.summary', {
                    shows: t('planner.shows', { count: scheduled }),
                    screens: t('planner.screens', { count: screenCount }),
                    cancelled,
                  })}
            </span>
          )}
        </p>
      </div>
      <div className={cx('grid items-start gap-6', open && 'xl:grid-cols-[minmax(0,1fr)_24rem]')}>
        {open && planner.data && (
          <NewShowtimePanel
            className="xl:sticky xl:top-24 xl:col-start-2 xl:row-start-1"
            date={date}
            today={today}
            now={now}
            cinemas={planner.data.cinemas}
            showtimes={data?.showtimes ?? []}
            films={films}
            draft={draft}
            setDraft={setDraft}
            preview={preview}
            onDate={goTo}
            onClose={close}
          />
        )}
        <div className="grid min-w-0 gap-6 xl:col-start-1 xl:row-start-1">
          {planner.isPlaceholderData ? (
            <div aria-busy="true" className="grid gap-3">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-11/12" />
              <Skeleton className="h-5 w-4/5" />
            </div>
          ) : (
            <Loaded
              query={planner}
              isEmpty={(day) => day.cinemas.length === 0}
              empty={t('planner.noCinemas')}
            >
              {(day) => (
                <div className="grid gap-6">
                  {day.cinemas.map((cinema) => (
                    <DayTimeline
                      key={cinema.id}
                      cinema={cinema}
                      showtimes={day.showtimes.filter((s) => s.cinema.id === cinema.id)}
                      date={date}
                      hours={hours}
                      now={nowLine}
                      named={day.cinemas.length > 1}
                      ghost={
                        preview
                          ? {
                              screenId: draft.screenId,
                              start: preview.start,
                              end: preview.end,
                              clash: preview.clashes.length > 0,
                            }
                          : null
                      }
                    />
                  ))}
                  <TimelineLegend />
                </div>
              )}
            </Loaded>
          )}
        </div>
      </div>
    </AdminPage>
  );
}

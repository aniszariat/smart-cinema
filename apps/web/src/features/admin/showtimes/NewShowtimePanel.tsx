import {
  addDays,
  BULK_MAX_DAYS,
  createShowtime,
  createShowtimesBulk,
  showtimeOverlapDetailsSchema,
  tunisLocalToUtc,
  validationDetailsSchema,
  type AdminShowtime,
  type FilmFormat,
  type PlannerCinema,
  type ShowtimeOverlapDetails,
} from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  type SyntheticEvent,
} from 'react';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../../app/language';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { cx } from '../../../components/cx';
import { Field, FieldError, inputClass, SelectField } from '../../../components/Field';
import { Icon } from '../../../components/Icon';
import { IconButton } from '../../../components/IconButton';
import { useToast } from '../../../components/toastContext';
import { ApiError, apiRequest } from '../../../lib/api';
import { formatDay, formatTime } from '../../../lib/format';
import { failure, useFormAlert } from '../../auth/useFormAlert';
import { versionLabels } from '../../browse/versions';
import { adminFilmQuery } from '../films/queries';
import { errorText } from '../form';
import { useAdminT } from '../i18n';
import {
  clock,
  DRAFT_FIELDS,
  draftDays,
  draftProblems,
  minutesInto,
  nextFreeStart,
  parseClock,
  versionChoices,
  versionFields,
  WEEK,
  type DraftField,
  type Preview,
  type ShowtimeDraft,
  type VersionChoice,
} from './plan';
import { refreshShowtimes } from './queries';

/** A Sunday: day `n` after it falls on weekday `n`, to name the days of the week. */
const A_SUNDAY = '2026-12-27';

export interface FilmChoice {
  id: string;
  title: string;
  runtimeMinutes: number;
  isPublished: boolean;
}

type Problems = Partial<Record<DraftField, string>>;

/**
 * The create form (docs/01 AD-06): film, screen, format, language version, day and start, and an
 * optional weekly repeat. The timeline beside it shows where the show would go; the server checks
 * every day for clashes before saving anything.
 */
export function NewShowtimePanel({
  date,
  today,
  now,
  cinemas,
  showtimes,
  films,
  draft,
  setDraft,
  preview,
  onDate,
  onClose,
  className,
}: {
  date: string;
  today: string;
  now: number;
  cinemas: readonly PlannerCinema[];
  /** The day's showtimes, for the next free start. */
  showtimes: readonly AdminShowtime[];
  films: readonly FilmChoice[];
  draft: ShowtimeDraft;
  setDraft: Dispatch<SetStateAction<ShowtimeDraft>>;
  preview: Preview | null;
  /** The day shown by the planner, which the new showtime is on. */
  onDate: (date: string) => void;
  onClose: () => void;
  className?: string;
}) {
  const { t } = useAdminT();
  const { t: siteT } = useTranslation();
  const lang = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const alert = useFormAlert();
  const headingId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const filmRef = useRef<HTMLSelectElement>(null);
  const [shown, setShown] = useState<ReadonlySet<DraftField>>(new Set());
  const [refused, setRefused] = useState<Problems>({});
  const [overlap, setOverlap] = useState<ShowtimeOverlapDetails['clashes'] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    filmRef.current?.focus();
  }, []);

  const film = useQuery({ ...adminFilmQuery(draft.filmId), enabled: draft.filmId !== '' });
  const choices = versionChoices(film.data?.originalLanguage ?? 'en');
  const version: VersionChoice = choices.includes(draft.version) ? draft.version : 'vo';
  const screens = cinemas.flatMap((cinema) => cinema.screens);
  const screen = screens.find((s) => s.id === draft.screenId);
  const days = draftDays(draft, date);
  const problems: Problems = { ...draftProblems(draft, date, new Date(now)), ...refused };
  const errorOf = (field: DraftField) =>
    shown.has(field) ? errorText(t, problems[field]) : undefined;

  const change = (patch: Partial<ShowtimeDraft>, field: DraftField, show = false) => {
    setDraft((current) => ({ ...current, ...patch }));
    setOverlap(null);
    setRefused((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => key !== field)),
    );
    if (show) leave(field);
  };
  const leave = (field: DraftField) => {
    setShown((current) => new Set(current).add(field));
  };
  const focus = (field: DraftField) => {
    formRef.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
  };

  const versionText = (choice: VersionChoice) => {
    const labels = versionLabels(
      {
        version: choice === 'vf' ? 'dubbed' : 'original',
        ...versionFields(choice, film.data?.originalLanguage ?? 'en'),
      },
      siteT,
    );
    return `${labels.short} · ${labels.long}`;
  };
  const weekday = (day: number, style: 'short' | 'long') =>
    formatDay(addDays(A_SUNDAY, day), lang, { weekday: style });
  const time = (iso: string) => formatTime(iso, lang);

  const refuse = (error: unknown) => {
    if (error instanceof ApiError && error.code === 'SHOWTIME_OVERLAP') {
      const details = showtimeOverlapDetailsSchema.safeParse(error.details);
      setOverlap(details.success ? details.data.clashes : []);
      focus('start');
      return;
    }
    const issues =
      error instanceof ApiError && error.code === 'VALIDATION_FAILED'
        ? (validationDetailsSchema.safeParse(error.details).data?.issues ?? [])
        : [];
    const found: Problems = {};
    for (const issue of issues) {
      if (issue.path === 'startsAt' || issue.path === 'from') {
        found.start = /year/i.test(issue.message) ? 'planner.error.tooFar' : 'planner.error.past';
      } else if (issue.path === 'screenId') found.screenId = 'planner.error.noLayout';
      else if (issue.path === 'format') found.format = 'planner.error.noPrice';
      else if (issue.path === 'filmId') found.filmId = 'planner.error.film';
      else if (issue.path === 'to') found.until = 'planner.error.untilFar';
      else if (issue.path === 'weekdays') found.weekdays = 'planner.error.days';
    }
    const first = DRAFT_FIELDS.find((field) => found[field]);
    if (first) {
      setRefused(found);
      setShown(new Set(DRAFT_FIELDS));
      focus(first);
      return;
    }
    alert.show(t(failure(error, {}), { ns: 'translation' }));
  };

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setShown(new Set(DRAFT_FIELDS));
    const first = DRAFT_FIELDS.find((field) => problems[field]);
    if (first) {
      focus(first);
      return;
    }
    if (preview?.clashes.length) {
      focus('start');
      return;
    }
    alert.clear();
    setBusy(true);
    try {
      const { originalLanguage } = await queryClient.query(adminFilmQuery(draft.filmId));
      const fields = {
        filmId: draft.filmId,
        screenId: draft.screenId,
        format: draft.format as FilmFormat,
        ...versionFields(version, originalLanguage),
      };
      const created =
        draft.until > date
          ? (
              await apiRequest(createShowtimesBulk, {
                body: {
                  ...fields,
                  time: draft.start,
                  from: date,
                  to: draft.until,
                  weekdays: draft.weekdays,
                },
                language: lang,
              })
            ).showtimes
          : [
              await apiRequest(createShowtime, {
                body: {
                  ...fields,
                  startsAt: tunisLocalToUtc(date, parseClock(draft.start) ?? 0).toISOString(),
                },
                language: lang,
              }),
            ];
      await refreshShowtimes(queryClient);
      const [first] = created;
      if (first) {
        toast(
          created.length > 1
            ? t('planner.createdMany', {
                count: created.length,
                title: first.film.title,
                screen: first.screen.name,
              })
            : t('planner.created', {
                title: first.film.title,
                screen: first.screen.name,
                day: formatDay(date, lang),
                time: time(first.startsAt),
              }),
          { tone: 'success' },
        );
      }
      // Ready for the next show on the same screen: it starts when this one's cleaning ends.
      const sameDay = created.find((s) => {
        const start = minutesInto(date, s.startsAt);
        return start >= 0 && start < 1440;
      });
      const free = sameDay ? Math.ceil(minutesInto(date, sameDay.blockedUntil) / 15) * 15 : null;
      setDraft((current) => ({
        ...current,
        start: free !== null && free < 1440 ? clock(free) : '',
        until: date,
      }));
      setShown(new Set());
    } catch (error) {
      refuse(error);
    } finally {
      setBusy(false);
    }
  };

  const filmOption = (choice: FilmChoice) =>
    [
      choice.title,
      t('unit.minutes', { count: choice.runtimeMinutes }),
      ...(choice.isPublished ? [] : [t('planner.unpublished')]),
    ].join(' · ');
  const screenOptions = (cinema: PlannerCinema) =>
    cinema.screens.map((s) => (
      <option key={s.id} value={s.id} disabled={s.layoutVersion === 0}>
        {s.layoutVersion === 0 ? `${s.name} · ${t('planner.noLayout')}` : s.name}
      </option>
    ));

  return (
    <aside
      aria-labelledby={headingId}
      className={cx(
        'grid content-start gap-4 rounded-card border border-border bg-surface-raised p-5',
        className,
      )}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-h3">
          {t('planner.newTitle')}
        </h2>
        <IconButton icon="close" label={t('planner.close')} onClick={onClose} />
      </div>
      <form
        ref={formRef}
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        {alert.node}
        <SelectField
          ref={filmRef}
          name="filmId"
          label={t('planner.film')}
          value={draft.filmId}
          error={errorOf('filmId')}
          onChange={(event) => {
            change({ filmId: event.currentTarget.value }, 'filmId', true);
          }}
        >
          <option value="">{t('planner.choose')}</option>
          {films.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {filmOption(choice)}
            </option>
          ))}
        </SelectField>
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            name="screenId"
            label={t('planner.screen')}
            value={draft.screenId}
            error={errorOf('screenId')}
            onChange={(event) => {
              const next = screens.find((s) => s.id === event.currentTarget.value);
              const free = next && !draft.start ? nextFreeStart(showtimes, next.id, date) : null;
              const format =
                draft.format && next?.formats.includes(draft.format)
                  ? draft.format
                  : (next?.formats[0] ?? '');
              change(
                {
                  screenId: event.currentTarget.value,
                  format,
                  ...(free === null ? {} : { start: clock(free) }),
                },
                'screenId',
                true,
              );
            }}
          >
            <option value="">{t('planner.choose')}</option>
            {cinemas.length > 1
              ? cinemas.map((cinema) => (
                  <optgroup key={cinema.id} label={cinema.name}>
                    {screenOptions(cinema)}
                  </optgroup>
                ))
              : cinemas.map(screenOptions)}
          </SelectField>
          <SelectField
            name="format"
            label={t('planner.format')}
            value={draft.format}
            disabled={!screen}
            error={errorOf('format')}
            onChange={(event) => {
              change({ format: event.currentTarget.value as FilmFormat }, 'format', true);
            }}
          >
            {screen ? (
              screen.formats.map((format) => (
                <option key={format} value={format}>
                  {format}
                </option>
              ))
            ) : (
              <option value="">—</option>
            )}
          </SelectField>
        </div>
        <SelectField
          name="version"
          label={t('planner.version')}
          value={version}
          onChange={(event) => {
            setDraft((current) => ({
              ...current,
              version: event.currentTarget.value as VersionChoice,
            }));
          }}
        >
          {choices.map((choice) => (
            <option key={choice} value={choice}>
              {versionText(choice)}
            </option>
          ))}
        </SelectField>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('planner.date')} error={errorOf('date')}>
            {(ids) => (
              <input
                {...ids}
                name="date"
                type="date"
                className={inputClass}
                value={date}
                min={today}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
                    setOverlap(null);
                    onDate(value);
                  }
                }}
                onBlur={() => {
                  leave('date');
                }}
              />
            )}
          </Field>
          <Field label={t('planner.start')} error={errorOf('start')}>
            {(ids) => (
              <input
                {...ids}
                name="start"
                type="time"
                step={300}
                className={cx(inputClass, 'tabular-nums')}
                value={draft.start}
                onChange={(event) => {
                  change({ start: event.currentTarget.value }, 'start');
                }}
                onBlur={() => {
                  leave('start');
                }}
              />
            )}
          </Field>
        </div>
        {preview && (
          <p className="-mt-2 text-caption text-muted tabular-nums">
            {t('planner.ends', {
              end: clock(preview.end),
              runtime: preview.runtime,
              preshow: preview.preshow,
            })}
          </p>
        )}
        <div aria-live="polite" className="empty:hidden">
          {overlap ? (
            <Alert
              tone="danger"
              title={t(overlap.length > 1 ? 'planner.busyDays' : 'planner.busyServer', {
                screen: screen?.name ?? '',
              })}
            >
              <ul className="grid gap-1">
                {overlap.map((clash) => (
                  <li key={`${clash.date}-${clash.showtimeId}`}>
                    {t('planner.clashOn', {
                      day: formatDay(clash.date, lang),
                      title: clash.filmTitle,
                      range: `${time(clash.startsAt)}–${time(clash.endsAt)}`,
                    })}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-muted">{t('planner.busyHint')}</p>
            </Alert>
          ) : preview?.clashes.length ? (
            <Alert
              tone="danger"
              title={t('planner.busy', {
                screen: preview.screenName,
                start: clock(preview.start),
                end: clock(preview.end),
              })}
            >
              <ul className="grid gap-1">
                {preview.clashes.map((clash) => {
                  const range = `${time(clash.startsAt)}–${time(clash.endsAt)}`;
                  const inCleaning = preview.start >= minutesInto(date, clash.endsAt);
                  return (
                    <li key={clash.id}>
                      {inCleaning
                        ? t('planner.clashCleaning', {
                            title: clash.film.title,
                            range,
                            until: time(clash.blockedUntil),
                          })
                        : t('planner.clash', { title: clash.film.title, range })}
                    </li>
                  );
                })}
              </ul>
              <p className="mt-1 text-muted">{t('planner.busyHint')}</p>
            </Alert>
          ) : preview ? (
            <p className="flex items-center gap-2 text-small text-success">
              <Icon name="check" size={16} />
              {t('planner.free', { screen: preview.screenName })}
            </p>
          ) : null}
        </div>
        <fieldset className="grid gap-3 rounded-lg border border-border p-3.5">
          <legend className="px-1.5 text-small font-semibold">{t('planner.repeat')}</legend>
          <div role="group" aria-label={t('planner.days')} className="flex flex-wrap gap-1">
            {WEEK.map((day, index) => {
              const pressed = draft.weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  name={index === 0 ? 'weekdays' : undefined}
                  aria-pressed={pressed}
                  aria-label={weekday(day, 'long')}
                  className={cx(
                    'min-h-9 min-w-10 rounded-full border px-1.5 text-small font-semibold',
                    pressed
                      ? 'border-text bg-text text-bg'
                      : 'border-border-strong text-text hover:bg-hover',
                  )}
                  onClick={() => {
                    change(
                      {
                        weekdays: pressed
                          ? draft.weekdays.filter((d) => d !== day)
                          : [...draft.weekdays, day],
                      },
                      'weekdays',
                      true,
                    );
                  }}
                >
                  {weekday(day, 'short')}
                </button>
              );
            })}
          </div>
          {errorOf('weekdays') && <FieldError>{errorOf('weekdays')}</FieldError>}
          <Field label={t('planner.until')} error={errorOf('until')}>
            {(ids) => (
              <input
                {...ids}
                name="until"
                type="date"
                className={inputClass}
                value={draft.until}
                min={date}
                max={addDays(date, BULK_MAX_DAYS - 1)}
                onChange={(event) => {
                  change({ until: event.currentTarget.value }, 'until');
                }}
                onBlur={() => {
                  leave('until');
                }}
              />
            )}
          </Field>
          <p className="text-caption text-muted">
            {draft.until > date
              ? t('planner.repeatMany', {
                  count: days.length,
                  from: formatDay(date, lang),
                  to: formatDay(draft.until, lang),
                })
              : t('planner.repeatNone')}
          </p>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t('form.cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={busy}>
            {days.length > 1
              ? t('planner.createMany', { count: days.length })
              : t('planner.create')}
          </Button>
        </div>
      </form>
    </aside>
  );
}

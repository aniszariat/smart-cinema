import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useLocale } from '../../../app/language';
import { Chip } from '../../../components/Chip';
import { SelectField, TextField } from '../../../components/Field';
import { useAdminT } from '../i18n';
import { adminCinemasQuery, adminFilmChoicesQuery } from '../queries';
import { useAdminScope } from '../scope';
import { periodError, QUICK_RANGES, quickRange, type Period } from './period';

/**
 * The report filters (RP-05): the period, typed or picked from quick ranges, the cinema (super
 * admins; the same choice as the top bar's, managers are locked to theirs) and the film.
 */
export function ReportFilters({
  period,
  today,
  onPeriod,
  filmId,
  onFilm,
}: {
  period: Period;
  today: string;
  onPeriod: (period: Period) => void;
  filmId: string | undefined;
  onFilm: (filmId: string | undefined) => void;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const { isSuper, cinemaId, setCinemaId } = useAdminScope();
  const cinemas = useQuery({ ...adminCinemasQuery(lang), enabled: isSuper }).data?.cinemas;
  const films = useQuery(adminFilmChoicesQuery(lang)).data;

  return (
    <form
      aria-label={t('reports.filters')}
      onSubmit={(event) => {
        event.preventDefault();
      }}
      className="flex flex-wrap items-end gap-4 rounded-card border border-border bg-surface px-5 py-4"
    >
      <PeriodFields period={period} onPeriod={onPeriod} />
      <div role="group" aria-label={t('reports.quickRanges')} className="flex flex-wrap gap-2">
        {QUICK_RANGES.map((range) => {
          const value = quickRange(range, today);
          return (
            <Chip
              key={range}
              pressed={value.from === period.from && value.to === period.to}
              onClick={() => {
                onPeriod(value);
              }}
              className="min-h-11"
            >
              {t(`reports.${range}`)}
            </Chip>
          );
        })}
      </div>
      {isSuper && (
        <SelectField
          label={t('topbar.cinema')}
          value={cinemaId ?? ''}
          onChange={(event) => {
            setCinemaId(event.target.value || undefined);
          }}
          className="min-w-45 flex-[1_1_11rem]"
        >
          <option value="">{t('topbar.allCinemas')}</option>
          {cinemas?.map((cinema) => (
            <option key={cinema.id} value={cinema.id}>
              {cinema.isActive ? cinema.name : t('topbar.inactive', { name: cinema.name })}
            </option>
          ))}
          {!cinemas && cinemaId && <option value={cinemaId}>…</option>}
        </SelectField>
      )}
      <SelectField
        label={t('reports.film')}
        value={filmId ?? ''}
        onChange={(event) => {
          onFilm(event.target.value || undefined);
        }}
        className="min-w-45 flex-[1_1_11rem]"
      >
        <option value="">{t('reports.allFilms')}</option>
        {films?.map((film) => (
          <option key={film.id} value={film.id}>
            {film.title}
          </option>
        ))}
        {!films && filmId && <option value={filmId}>…</option>}
      </SelectField>
    </form>
  );
}

/** From and To: a period that the API would refuse is explained and not asked for. */
function PeriodFields({
  period,
  onPeriod,
}: {
  period: Period;
  onPeriod: (period: Period) => void;
}) {
  const { t } = useAdminT();
  const [draft, setDraft] = useState(period);
  // A period picked elsewhere (a quick range, the browser's back button) replaces what was typed.
  const [shown, setShown] = useState(period);
  if (shown.from !== period.from || shown.to !== period.to) {
    setShown(period);
    setDraft(period);
  }
  const error = periodError(draft);
  const change = (next: Period) => {
    setDraft(next);
    if (!periodError(next)) onPeriod(next);
  };
  const message = error && t(`reports.error.${error}`);
  return (
    <>
      <TextField
        type="date"
        label={t('reports.from')}
        value={draft.from}
        required
        onChange={(event) => {
          change({ ...draft, from: event.target.value });
        }}
        error={error === 'missing' && !draft.from ? message : undefined}
        className="w-44"
      />
      <TextField
        type="date"
        label={t('reports.to')}
        value={draft.to}
        required
        onChange={(event) => {
          change({ ...draft, to: event.target.value });
        }}
        error={error && (error !== 'missing' || !draft.to) ? message : undefined}
        className="w-44"
      />
    </>
  );
}

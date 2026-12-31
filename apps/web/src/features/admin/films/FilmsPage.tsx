import type { AdminFilmListQuery, AdminFilmSummary, Locale } from '@smart-cinema/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useLocale } from '../../../app/language';
import { buttonClass } from '../../../components/buttonClass';
import { cx } from '../../../components/cx';
import { Checkbox, SelectField, TextField } from '../../../components/Field';
import { Icon } from '../../../components/Icon';
import { formatDay, formatList } from '../../../lib/format';
import { genresQuery } from '../../browse/queries';
import { useAdminT } from '../i18n';
import { useAdminPath } from '../paths';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import { Pagination } from '../shell/Pagination';
import {
  cellClass,
  headCellClass,
  numberCellClass,
  numberHeadClass,
  tableClass,
  tableScrollClass,
} from '../shell/table';
import { adminFilmsQuery } from './queries';
import { TranslationChips } from './TranslationChips';

const STATUSES = ['now_showing', 'coming_soon', 'not_showing', 'unpublished'] as const;
type StatusFilter = (typeof STATUSES)[number];
const isStatus = (value: string | null): value is StatusFilter =>
  (STATUSES as readonly (string | null)[]).includes(value);

/** AD-04: the chain's one film catalogue (super admins), filters kept in the address. */
export function FilmsPage() {
  const { t } = useAdminT();
  const lang = useLocale();
  const path = useAdminPath();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const asked = params.get('status');
  const status = isStatus(asked) ? asked : undefined;
  const genre = params.get('genre') ?? undefined;
  const missing = params.get('missing') === 'true';
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  const query: AdminFilmListQuery = {
    page,
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
    ...(genre ? { genre } : {}),
    ...(missing ? { missing: 'true' as const } : {}),
  };
  const films = useQuery({ ...adminFilmsQuery(lang, query), placeholderData: keepPreviousData });
  const genres = useQuery(genresQuery(lang));

  /** Changes filters; any change but the page goes back to the first page. */
  const update = (changes: Record<string, string | undefined>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        if (!('page' in changes)) next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  // The search follows typing, a moment after the last key.
  const [typed, setTyped] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const filtered = q !== '' || status !== undefined || genre !== undefined || missing;

  return (
    <AdminPage
      title={t('nav.films')}
      lead={t('films.lead')}
      actions={
        <>
          {films.data?.tmdbEnabled && (
            <Link to={path('films/import')} className={buttonClass()}>
              <Icon name="download" />
              {t('films.import')}
            </Link>
          )}
          <Link to={path('films/new')} className={buttonClass({ variant: 'primary' })}>
            <Icon name="plus" />
            {t('films.add')}
          </Link>
        </>
      }
    >
      <div role="search" className="flex flex-wrap items-end gap-4">
        <TextField
          type="search"
          label={t('films.search')}
          placeholder={t('films.searchPlaceholder')}
          start={<Icon name="search" />}
          value={typed}
          onChange={(event) => {
            const value = event.currentTarget.value;
            setTyped(value);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => {
              update({ q: value.trim() || undefined });
            }, 250);
          }}
          className="w-full sm:w-80"
        />
        <SelectField
          label={t('films.status')}
          value={status ?? ''}
          onChange={(event) => {
            update({ status: event.currentTarget.value || undefined });
          }}
          className="w-full sm:w-48"
        >
          <option value="">{t('films.statusAll')}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`films.state.${s}`)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('films.genre')}
          value={genre ?? ''}
          onChange={(event) => {
            update({ genre: event.currentTarget.value || undefined });
          }}
          className="w-full sm:w-48"
        >
          <option value="">{t('films.genreAll')}</option>
          {(genres.data ?? []).map((g) => (
            <option key={g.slug} value={g.slug}>
              {g.name}
            </option>
          ))}
        </SelectField>
        <Checkbox
          label={t('films.missing')}
          checked={missing}
          onChange={(event) => {
            update({ missing: event.currentTarget.checked ? 'true' : undefined });
          }}
          className="min-h-12 content-center"
        />
      </div>

      <section
        aria-label={t('nav.films')}
        className={cx('rounded-card border border-border bg-surface', !films.data && 'p-5')}
      >
        <Loaded query={films}>
          {(data) => (
            <>
              <FilmTable
                films={data.items}
                empty={
                  filtered ? (
                    <>
                      {t('films.none')}{' '}
                      <button
                        type="button"
                        className="font-medium text-text underline underline-offset-4"
                        onClick={() => {
                          setTyped('');
                          update({
                            q: undefined,
                            status: undefined,
                            genre: undefined,
                            missing: undefined,
                          });
                        }}
                      >
                        {t('films.clear')}
                      </button>
                    </>
                  ) : undefined
                }
              />
              <Pagination
                page={data.page}
                pageSize={data.pageSize}
                total={data.total}
                label="films.range"
                onPage={(next) => {
                  update({ page: String(next) });
                }}
              />
            </>
          )}
        </Loaded>
      </section>
    </AdminPage>
  );
}

/** "2024 · Denis Villeneuve"; past two directors, the first one "and others". */
function byline(film: AdminFilmSummary, lang: Locale, others: (name: string) => string) {
  const [first = '', ...rest] = film.directors;
  const directors = rest.length > 1 ? others(first) : formatList(film.directors, lang);
  return directors ? `${String(film.year)} · ${directors}` : String(film.year);
}

function FilmTable({
  films,
  empty,
}: {
  films: readonly AdminFilmSummary[];
  empty: ReactNode | undefined;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const columns = [
    'film',
    'status',
    'genres',
    'runtime',
    'age',
    'release',
    'translations',
    'source',
  ] as const;
  return (
    <div className={tableScrollClass}>
      <table className={cx(tableClass, 'min-w-240')}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className={column === 'runtime' ? numberHeadClass : headCellClass}
              >
                {t(`films.col.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {films.length === 0 && (
            <tr>
              <td colSpan={columns.length} className={cx(cellClass, 'py-8 text-center text-muted')}>
                {empty ?? t('films.empty')}
              </td>
            </tr>
          )}
          {films.map((film) => (
            <tr key={film.id} className="transition-colors hover:bg-hover">
              <th scope="row" className={cellClass}>
                <Link
                  to={film.id}
                  className="group flex items-center gap-3 rounded-control outline-offset-4"
                >
                  <Thumb film={film} />
                  <span className="grid gap-0.5">
                    <span className="font-semibold underline decoration-border-strong underline-offset-4 group-hover:decoration-current">
                      {film.title}
                    </span>
                    <span className="text-caption font-normal text-muted">
                      {byline(film, lang, (name) => t('films.othersAfter', { name }))}
                    </span>
                  </span>
                </Link>
              </th>
              <td className={cx(cellClass, 'whitespace-nowrap')}>
                {film.isPublished ? (
                  t(`films.state.${film.status}`)
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <Icon name="eye-off" size={16} />
                    {t('films.state.unpublished')}
                  </span>
                )}
              </td>
              <td className={cx(cellClass, 'text-muted')}>
                {formatList(
                  film.genres.map((g) => g.name),
                  lang,
                )}
              </td>
              <td className={cx(numberCellClass, 'whitespace-nowrap')}>
                {t('unit.minutes', { count: film.runtimeMinutes })}
              </td>
              <td className={cx(cellClass, 'whitespace-nowrap')}>
                {film.ageRating === 'all' ? (
                  t('age.all', { ns: 'translation' })
                ) : (
                  <span dir="ltr">{film.ageRating}+</span>
                )}
              </td>
              <td className={cx(cellClass, 'whitespace-nowrap tabular-nums')}>
                {formatDay(film.releaseDate, lang, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </td>
              <td className={cellClass}>
                <TranslationChips done={film.translations} />
              </td>
              <td className={cx(cellClass, 'text-muted')}>{t(`films.source.${film.source}`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The poster, small; without one, the title's first letter on the title-card colour. */
function Thumb({ film }: { film: AdminFilmSummary }) {
  return film.posterUrl ? (
    <img
      src={film.posterUrl}
      alt=""
      width={32}
      height={48}
      loading="lazy"
      className="h-12 w-8 shrink-0 rounded-sm object-cover"
    />
  ) : (
    <span
      aria-hidden="true"
      className="grid h-12 w-8 shrink-0 place-items-center rounded-sm bg-surface-raised font-heading text-small font-semibold text-muted"
    >
      {film.title.charAt(0)}
    </span>
  );
}

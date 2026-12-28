import {
  filmFormatSchema,
  normalizeForSearch,
  type Cinema,
  type FilmFormat,
} from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Chip, RemovableChip } from '../../components/Chip';
import { EmptyState } from '../../components/EmptyState';
import { SelectField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { Sheet } from '../../components/Sheet';
import { Skeleton } from '../../components/Skeleton';
import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { formatNumber } from '../../lib/format';
import { toggle } from './filmFilters';
import { QueryError } from './QueryError';
import { cinemasQuery } from './queries';
import { SearchField } from './SearchField';

const FORMATS = filmFormatSchema.options;
const isFormat = (value: string): value is FilmFormat => filmFormatSchema.safeParse(value).success;

/** Columns of the cinema table from 768 px; on phones each row stacks its details. */
const rowGrid =
  'grid grid-cols-[minmax(0,1fr)_24px] items-center gap-x-4 gap-y-1.5 px-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_80px_24px]';

/** Cinema list (docs/01 C-05): search by name or city, filter by city and format. */
export function CinemasPage() {
  const { t } = useTranslation();
  const lang = useLocale();
  useDocumentTitle(t('cinemas.title'));
  const cinemas = useQuery(cinemasQuery(lang));
  const [params, setParams] = useSearchParams();
  const [sheetOpen, setSheetOpen] = useState(false);

  // All cinemas come in one answer, so the list is filtered here as the visitor types; the address
  // follows a moment later, so a filtered list can be shared.
  const urlQ = params.get('q') ?? '';
  const [q, setQ] = useState(urlQ);
  const city = params.get('city') ?? undefined;
  const formats = params.getAll('format').filter(isFormat);
  const setFilters = (next: { city?: string; formats?: FilmFormat[] }) => {
    const merged = { city, formats, ...next };
    const search = new URLSearchParams();
    if (q) search.set('q', q);
    if (merged.city) search.set('city', merged.city);
    for (const format of merged.formats) search.append('format', format);
    setParams(search, { replace: true, preventScrollReset: true });
  };
  useEffect(() => {
    if (q === urlQ) return;
    const timer = setTimeout(() => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (q) next.set('q', q);
          else next.delete('q');
          return next;
        },
        { replace: true, preventScrollReset: true },
      );
    }, 250);
    return () => {
      clearTimeout(timer);
    };
  }, [q, urlQ, setParams]);

  const all = cinemas.data ?? [];
  const cities = [...new Map(all.map((c) => [c.city.slug, c.city])).values()].sort((a, b) =>
    a.name.localeCompare(b.name, lang),
  );
  const words = normalizeForSearch(q).split(/\s+/).filter(Boolean);
  const matches = (cinema: Cinema) => {
    const text = normalizeForSearch(`${cinema.name} ${cinema.city.name} ${cinema.address}`);
    return (
      words.every((word) => text.includes(word)) &&
      (!city || cinema.city.slug === city) &&
      formats.every((format) => cinema.formats.includes(format))
    );
  };
  const list = all.filter(matches);
  const filterCount = (city ? 1 : 0) + formats.length;
  const cityName = cities.find((c) => c.slug === city)?.name ?? city;
  const reset = () => {
    setFilters({ city: undefined, formats: [] });
  };

  return (
    <div className={`${containerClass} pt-7`}>
      <div className="mb-5 grid gap-2">
        <h1 className="text-h1">{t('cinemas.title')}</h1>
        <p className="max-w-[70ch] text-muted">{t('cinemas.description')}</p>
      </div>

      <div className="mt-4 mb-3 flex flex-wrap items-end gap-3">
        <SearchField
          label={t('films.search')}
          placeholder={t('cinemas.searchPlaceholder')}
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
          }}
          className="min-w-0 flex-[1_1_260px] sm:max-w-md"
        />
        <Button
          aria-haspopup="dialog"
          onClick={() => {
            setSheetOpen(true);
          }}
        >
          <Icon name="filter" />
          {t('films.filters')}
          {filterCount > 0 && (
            <span className="num inline-grid h-5.5 min-w-5.5 place-items-center rounded-full bg-text px-1.5 text-caption font-semibold text-bg">
              {formatNumber(filterCount, lang)}
            </span>
          )}
        </Button>
      </div>

      {filterCount > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {city && cityName && (
            <RemovableChip
              name={cityName}
              onRemove={() => {
                setFilters({ city: undefined });
              }}
            >
              {cityName}
            </RemovableChip>
          )}
          {formats.map((format) => (
            <RemovableChip
              key={format}
              name={format}
              onRemove={() => {
                setFilters({ formats: formats.filter((f) => f !== format) });
              }}
            >
              {format}
            </RemovableChip>
          ))}
          <Button variant="ghost" size="sm" onClick={reset}>
            {t('films.clearAll')}
          </Button>
        </div>
      )}

      {cinemas.isError ? (
        <QueryError onRetry={() => void cinemas.refetch()} />
      ) : (
        <div className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
          <div
            aria-hidden="true"
            className={`${rowGrid} hidden border-b border-border py-3 text-small font-medium text-muted md:grid`}
          >
            <span>{t('cinemas.columns.cinema')}</span>
            <span>{t('cinemas.columns.city')}</span>
            <span>{t('cinemas.columns.formats')}</span>
            <span>{t('cinemas.columns.screens')}</span>
            <span />
          </div>
          {!cinemas.data ? (
            <div className="grid gap-3 p-4">
              {Array.from({ length: 6 }, (_, index) => (
                <Skeleton key={index} className="h-10" />
              ))}
            </div>
          ) : list.length === 0 ? (
            <EmptyState
              className="rounded-none border-0"
              title={t('cinemas.empty')}
              action={
                <Button
                  onClick={() => {
                    setQ('');
                    setParams(new URLSearchParams(), { replace: true, preventScrollReset: true });
                  }}
                >
                  {t('films.empty.clear')}
                </Button>
              }
            />
          ) : (
            <ul>
              {list.map((cinema) => (
                <li key={cinema.id} className="border-t border-border first:border-t-0">
                  <Link
                    to={`/${lang}/cinemas/${cinema.slug}`}
                    className={`${rowGrid} py-4 text-text no-underline hover:bg-hover`}
                  >
                    <span className="font-semibold text-link">{cinema.name}</span>
                    <span className="col-start-1 flex flex-wrap items-center gap-1.5 text-small text-muted md:hidden">
                      {cinema.city.name} ·{' '}
                      {t('cinemas.screens', {
                        count: cinema.screens.length,
                        n: formatNumber(cinema.screens.length, lang),
                      })}
                    </span>
                    <span className="hidden md:block">{cinema.city.name}</span>
                    <span className="hidden flex-wrap gap-1.5 md:flex">
                      {cinema.formats.map((format) => (
                        <Badge key={format}>{format}</Badge>
                      ))}
                    </span>
                    <span className="num hidden md:block">
                      {formatNumber(cinema.screens.length, lang)}
                    </span>
                    <Icon
                      name="chevron-end"
                      className="col-start-2 row-span-2 row-start-1 text-muted md:col-start-auto md:row-span-1"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-small text-muted">
            <span aria-live="polite">
              {t('cinemas.range', {
                from: formatNumber(list.length ? 1 : 0, lang),
                to: formatNumber(list.length, lang),
                total: formatNumber(list.length, lang),
              })}
            </span>
            <div className="flex gap-2">
              <Button size="sm" disabled>
                <Icon name="chevron-start" size={16} />
                {t('common.previous')}
              </Button>
              <Button size="sm" disabled>
                {t('common.next')}
                <Icon name="chevron-end" size={16} />
              </Button>
            </div>
          </div>
        </div>
      )}

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={t('films.filters')}
        footer={
          <>
            <Button variant="ghost" onClick={reset}>
              {t('filters.reset')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setSheetOpen(false);
              }}
            >
              {t('common.close')}
            </Button>
          </>
        }
      >
        <SelectField
          label={t('filters.city')}
          value={city ?? ''}
          onChange={(event) => {
            setFilters({ city: event.target.value || undefined });
          }}
        >
          <option value="">{t('filters.allCities')}</option>
          {cities.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2.5 p-0 text-small font-medium">{t('filters.format')}</legend>
          <div className="flex flex-wrap gap-2">
            {FORMATS.map((format) => (
              <Chip
                key={format}
                pressed={formats.includes(format)}
                onClick={() => {
                  setFilters({ formats: toggle(formats, format) });
                }}
              >
                {format}
              </Chip>
            ))}
          </div>
        </fieldset>
      </Sheet>
    </div>
  );
}

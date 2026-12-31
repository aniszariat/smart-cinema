import {
  filmFormatSchema,
  tunisToday,
  upcomingDays,
  versionSchema,
  type Cinema,
  type City,
} from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { Button } from '../../components/Button';
import { Chip, RemovableChip } from '../../components/Chip';
import { SelectField } from '../../components/Field';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { containerClass } from '../../components/layout';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Sheet } from '../../components/Sheet';
import { Skeleton } from '../../components/Skeleton';
import { useDocumentTitle } from '../../app/documentTitle';
import { useLocale } from '../../app/language';
import { formatDay, formatDayOption, formatNumber } from '../../lib/format';
import {
  countFilters,
  filmFilterParams,
  filmListQuery,
  readFilmFilters,
  toggle,
  withoutFilters,
  type FilmFilters,
} from './filmFilters';
import { FilmCard, filmGridClass } from './FilmCard';
import { QueryError } from './QueryError';
import { cinemasQuery, filmsQuery, genresQuery } from './queries';
import { SearchField } from './SearchField';

const FORMATS = filmFormatSchema.options;
const VERSIONS = versionSchema.options;

/** Cities that have a cinema, in alphabetical order of their name in the page language. */
function citiesOf(cinemas: readonly Cinema[], lang: string): City[] {
  const bySlug = new Map(cinemas.map((cinema) => [cinema.city.slug, cinema.city]));
  return [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name, lang));
}

/** Film list (docs/01 C-02, C-03): now showing or coming soon, with search and filters. */
export function FilmsPage() {
  const { t } = useTranslation();
  const lang = useLocale();
  useDocumentTitle(t('films.title'));
  const [params, setParams] = useSearchParams();
  const filters = readFilmFilters(params);
  const films = useQuery(filmsQuery(lang, filmListQuery(filters)));
  const cinemas = useQuery(cinemasQuery(lang));
  const genres = useQuery(genresQuery(lang));
  const [sheetOpen, setSheetOpen] = useState(false);

  const update = useCallback(
    (change: (current: FilmFilters) => FilmFilters) => {
      setParams((current) => filmFilterParams(change(readFilmFilters(current))), {
        replace: true,
        preventScrollReset: true,
      });
    },
    [setParams],
  );

  // The search box updates the address a moment after typing stops.
  const [text, setText] = useState(filters.q);
  const [shownQ, setShownQ] = useState(filters.q);
  if (filters.q !== shownQ) {
    // The address changed (cleared, back button): show its search.
    setShownQ(filters.q);
    setText(filters.q);
  }
  useEffect(() => {
    if (text.trim() === filters.q.trim()) return;
    const timer = setTimeout(() => {
      update((current) => ({ ...current, q: text }));
    }, 250);
    return () => {
      clearTimeout(timer);
    };
  }, [text, filters.q, update]);

  const cities = citiesOf(cinemas.data ?? [], lang);
  const today = tunisToday();
  const filterCount = countFilters(filters);
  const count = films.data?.length ?? 0;
  const countText = t('films.count', { count, n: formatNumber(count, lang) });

  /* Active filters as removable chips. */
  const chips: { key: string; name: string; remove: (f: FilmFilters) => FilmFilters }[] = [];
  if (filters.city) {
    chips.push({
      key: 'city',
      name: cities.find((c) => c.slug === filters.city)?.name ?? filters.city,
      remove: (f) => ({ ...f, city: undefined }),
    });
  }
  if (filters.cinema) {
    chips.push({
      key: 'cinema',
      name: cinemas.data?.find((c) => c.slug === filters.cinema)?.name ?? filters.cinema,
      remove: (f) => ({ ...f, cinema: undefined }),
    });
  }
  if (filters.date) {
    chips.push({
      key: 'date',
      name: formatDayOption(filters.date, today, lang),
      remove: (f) => ({ ...f, date: undefined }),
    });
  }
  for (const slug of filters.genre) {
    chips.push({
      key: `genre-${slug}`,
      name: genres.data?.find((g) => g.slug === slug)?.name ?? slug,
      remove: (f) => ({ ...f, genre: f.genre.filter((g) => g !== slug) }),
    });
  }
  for (const format of filters.format) {
    chips.push({
      key: `format-${format}`,
      name: format,
      remove: (f) => ({ ...f, format: f.format.filter((x) => x !== format) }),
    });
  }
  for (const version of filters.version) {
    chips.push({
      key: `version-${version}`,
      name: t(`version.${version}Long`),
      remove: (f) => ({ ...f, version: f.version.filter((x) => x !== version) }),
    });
  }

  const clearFilters = () => {
    update(withoutFilters);
  };

  return (
    <div className={`${containerClass} pt-7`}>
      <div className="mb-5 grid gap-2">
        <h1 className="text-h1">{t('films.title')}</h1>
        <p className="max-w-[70ch] text-muted">{t('films.description')}</p>
      </div>

      <SegmentedControl
        label={t('films.view')}
        value={filters.status}
        onValueChange={(status) => {
          update((current) => ({ ...current, status }));
        }}
        items={[
          { value: 'now_showing', label: t('films.nowShowing') },
          { value: 'coming_soon', label: t('films.comingSoon') },
        ]}
      />

      <div className="mt-4 mb-3 flex flex-wrap items-end gap-3">
        <SearchField
          label={t('films.search')}
          placeholder={t('films.searchPlaceholder')}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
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

      {chips.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <RemovableChip
              key={chip.key}
              name={chip.name}
              onRemove={() => {
                update(chip.remove);
              }}
            >
              {chip.name}
            </RemovableChip>
          ))}
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            {t('films.clearAll')}
          </Button>
        </div>
      )}

      <p className="mb-4 text-small text-muted" aria-live="polite">
        {films.data ? countText : '\u00A0'}
      </p>

      {films.isError ? (
        <QueryError onRetry={() => void films.refetch()} />
      ) : !films.data ? (
        <div className={filmGridClass}>
          {Array.from({ length: 12 }, (_, index) => (
            <Skeleton key={index} className="aspect-[2/3] rounded-card" />
          ))}
        </div>
      ) : films.data.length === 0 ? (
        <EmptyState
          title={t('films.empty.title')}
          action={
            filterCount > 0 || filters.q ? (
              <Button
                onClick={() => {
                  setText('');
                  update((current) => ({ ...withoutFilters(current), q: '' }));
                }}
              >
                {t('films.empty.clear')}
              </Button>
            ) : undefined
          }
        >
          {t('films.empty.body')}
        </EmptyState>
      ) : (
        <div className={filmGridClass}>
          {films.data.map((film, index) => (
            <FilmCard
              key={film.id}
              film={film}
              eager={index < 6}
              extra={
                film.status === 'coming_soon' ? (
                  <span className="text-small text-muted">
                    {t('home.releaseFrom', {
                      date: formatDay(film.releaseDate, lang, { day: 'numeric', month: 'long' }),
                    })}
                  </span>
                ) : undefined
              }
            />
          ))}
        </div>
      )}

      <Sheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={t('films.filters')}
        footer={
          <>
            <Button variant="ghost" onClick={clearFilters}>
              {t('filters.reset')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setSheetOpen(false);
              }}
            >
              {t('filters.show', { films: countText })}
            </Button>
          </>
        }
      >
        <SelectField
          label={t('filters.city')}
          value={filters.city ?? ''}
          onChange={(event) => {
            const city = event.target.value || undefined;
            update((current) => {
              // A cinema in another city no longer fits.
              const cinema = cinemas.data?.find((c) => c.slug === current.cinema);
              const keepCinema = !city || cinema?.city.slug === city;
              return { ...current, city, cinema: keepCinema ? current.cinema : undefined };
            });
          }}
        >
          <option value="">{t('filters.allCities')}</option>
          {cities.map((city) => (
            <option key={city.slug} value={city.slug}>
              {city.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('filters.cinema')}
          value={filters.cinema ?? ''}
          onChange={(event) => {
            update((current) => ({ ...current, cinema: event.target.value || undefined }));
          }}
        >
          <option value="">{t('filters.allCinemas')}</option>
          {cinemas.data
            ?.filter((cinema) => !filters.city || cinema.city.slug === filters.city)
            .map((cinema) => (
              <option key={cinema.id} value={cinema.slug}>
                {cinema.name}
              </option>
            ))}
        </SelectField>
        <SelectField
          label={t('filters.date')}
          value={filters.date ?? ''}
          onChange={(event) => {
            update((current) => ({ ...current, date: event.target.value || undefined }));
          }}
        >
          <option value="">{t('filters.anyDay')}</option>
          {upcomingDays().map((day) => (
            <option key={day} value={day}>
              {formatDayOption(day, today, lang)}
            </option>
          ))}
        </SelectField>
        <ChipGroup legend={t('filters.genre')}>
          {genres.data?.map((genre) => (
            <Chip
              key={genre.slug}
              pressed={filters.genre.includes(genre.slug)}
              onClick={() => {
                update((current) => ({ ...current, genre: toggle(current.genre, genre.slug) }));
              }}
            >
              {genre.name}
            </Chip>
          ))}
        </ChipGroup>
        <ChipGroup legend={t('filters.format')}>
          {FORMATS.map((format) => (
            <Chip
              key={format}
              pressed={filters.format.includes(format)}
              onClick={() => {
                update((current) => ({ ...current, format: toggle(current.format, format) }));
              }}
            >
              {format}
            </Chip>
          ))}
        </ChipGroup>
        <ChipGroup legend={t('filters.version')}>
          {VERSIONS.map((version) => (
            <Chip
              key={version}
              pressed={filters.version.includes(version)}
              onClick={() => {
                update((current) => ({ ...current, version: toggle(current.version, version) }));
              }}
            >
              {t(`version.${version}Long`)}
            </Chip>
          ))}
        </ChipGroup>
      </Sheet>
    </div>
  );
}

function ChipGroup({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 border-0 p-0">
      <legend className="mb-2.5 p-0 text-small font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

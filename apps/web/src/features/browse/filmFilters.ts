import {
  filmFormatSchema,
  isoDateSchema,
  slugSchema,
  versionSchema,
  type FilmFormat,
  type FilmListQuery,
  type Version,
} from '@smart-cinema/shared';

/**
 * The film list's search and filters live in the address (`/fr/films?genre=comedy&format=IMAX`), so
 * the home page's finder can link to them and a filtered list can be shared. The names are the API's
 * query parameters; values that aren't valid are ignored rather than failing the request.
 */
export interface FilmFilters {
  status: 'now_showing' | 'coming_soon';
  q: string;
  genre: string[];
  city: string | undefined;
  cinema: string | undefined;
  date: string | undefined;
  format: FilmFormat[];
  version: Version[];
}

function one(params: URLSearchParams, name: string, valid: (value: string) => boolean) {
  const value = params.get(name);
  return value !== null && valid(value) ? value : undefined;
}

function many<T extends string>(
  params: URLSearchParams,
  name: string,
  valid: (v: string) => v is T,
) {
  return [...new Set(params.getAll(name))].filter(valid);
}

const isSlug = (value: string) => slugSchema.safeParse(value).success;
const isDate = (value: string) => isoDateSchema.safeParse(value).success;
const isFormat = (value: string): value is FilmFormat => filmFormatSchema.safeParse(value).success;
const isVersion = (value: string): value is Version => versionSchema.safeParse(value).success;

export function readFilmFilters(params: URLSearchParams): FilmFilters {
  return {
    status: params.get('status') === 'coming_soon' ? 'coming_soon' : 'now_showing',
    q: (params.get('q') ?? '').slice(0, 100),
    genre: many(params, 'genre', (v): v is string => isSlug(v)),
    city: one(params, 'city', isSlug),
    cinema: one(params, 'cinema', isSlug),
    date: one(params, 'date', isDate),
    format: many(params, 'format', isFormat),
    version: many(params, 'version', isVersion),
  };
}

export function filmFilterParams(filters: FilmFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.status === 'coming_soon') params.set('status', filters.status);
  if (filters.q.trim()) params.set('q', filters.q.trim());
  for (const genre of filters.genre) params.append('genre', genre);
  if (filters.city) params.set('city', filters.city);
  if (filters.cinema) params.set('cinema', filters.cinema);
  if (filters.date) params.set('date', filters.date);
  for (const format of filters.format) params.append('format', format);
  for (const version of filters.version) params.append('version', version);
  return params;
}

/** The API query for these filters (empty ones left out, so equal searches share a cache entry). */
export function filmListQuery(filters: FilmFilters): FilmListQuery {
  const query: FilmListQuery = { status: filters.status };
  if (filters.q.trim()) query.q = filters.q.trim();
  if (filters.genre.length) query.genre = filters.genre;
  if (filters.city) query.city = filters.city;
  if (filters.cinema) query.cinema = filters.cinema;
  if (filters.date) query.date = filters.date;
  if (filters.format.length) query.format = filters.format;
  if (filters.version.length) query.version = filters.version;
  return query;
}

/** The filters behind the Filters button (search and the now / coming soon switch aside). */
export function countFilters(filters: FilmFilters): number {
  return (
    filters.genre.length +
    filters.format.length +
    filters.version.length +
    [filters.city, filters.cinema, filters.date].filter(Boolean).length
  );
}

/** Same search and view, no filters. */
export function withoutFilters(filters: FilmFilters): FilmFilters {
  return {
    ...filters,
    genre: [],
    city: undefined,
    cinema: undefined,
    date: undefined,
    format: [],
    version: [],
  };
}

export function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

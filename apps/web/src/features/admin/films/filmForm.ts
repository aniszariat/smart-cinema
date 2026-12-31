/**
 * The film form (docs/01 AD-04) as plain data: the draft the page edits, the error of each field,
 * and the request body. Fields are named like the inputs: `text.en.title`, `credit.<key>.name`…
 */
import {
  isoDateSchema,
  LOCALES,
  mediaUrlSchema,
  SYNOPSIS_MAX_LENGTH,
  type AdminFilm,
  type AgeRating,
  type CreditRole,
  type FilmInput,
  type Locale,
} from '@smart-cinema/shared';

import { requiredText, wholeBetween } from '../form';

export const TITLE_MAX = 200;
export const NAME_MAX = 100;
export const MAX_GENRES = 6;
export const MAX_CREDITS = 60;

export interface CreditDraft {
  /** Stays with the person while rows are added and removed. */
  key: string;
  role: CreditRole;
  name: string;
  character: string;
}

export interface FilmDraft {
  texts: Record<Locale, { title: string; synopsis: string }>;
  originalTitle: string;
  originalLanguage: string;
  year: string;
  runtimeMinutes: string;
  ageRating: AgeRating | '';
  releaseDate: string;
  trailerUrl: string;
  genres: string[];
  credits: CreditDraft[];
  isPublished: boolean;
  posterUrl: string;
  backdropUrl: string;
}

let lastKey = 0;
export function creditKey(): string {
  lastKey += 1;
  return `p${String(lastKey)}`;
}

/** A new film starts hidden from customers, in English. */
export function filmDraft(film?: AdminFilm): FilmDraft {
  const texts = Object.fromEntries(
    LOCALES.map((l) => [
      l,
      { title: film?.texts[l].title ?? '', synopsis: film?.texts[l].synopsis ?? '' },
    ]),
  ) as FilmDraft['texts'];
  return {
    texts,
    originalTitle: film?.originalTitle ?? '',
    originalLanguage: film?.originalLanguage ?? 'en',
    year: film ? String(film.year) : '',
    runtimeMinutes: film ? String(film.runtimeMinutes) : '',
    ageRating: film?.ageRating ?? '',
    releaseDate: film?.releaseDate ?? '',
    trailerUrl: film?.trailerUrl ?? '',
    genres: film ? [...film.genres] : [],
    credits: (film?.credits ?? []).map((c) => ({
      key: creditKey(),
      role: c.role,
      name: c.name,
      character: c.character ?? '',
    })),
    isPublished: film?.isPublished ?? false,
    posterUrl: film?.posterUrl ?? '',
    backdropUrl: film?.backdropUrl ?? '',
  };
}

/** Whether a language has both its title and its synopsis. */
export function textState(text: { title: string; synopsis: string }): 'done' | 'partial' | 'empty' {
  const title = text.title.trim() !== '';
  const synopsis = text.synopsis.trim() !== '';
  if (title && synopsis) return 'done';
  return title || synopsis ? 'partial' : 'empty';
}

/** A link that may be left empty. */
export const isLink = (value: string) =>
  value.trim() === '' || mediaUrlSchema.safeParse(value.trim()).success;

const longest = (max: number) => (value: string) =>
  value.trim().length <= max ? null : `form.tooLong|${String(max)}`;

/** The fields in the page's order: the first wrong one gets focus. */
export function fieldOrder(draft: FilmDraft): string[] {
  return [
    ...LOCALES.flatMap((l) => [`text.${l}.title`, `text.${l}.synopsis`]),
    'originalTitle',
    'originalLanguage',
    'year',
    'runtimeMinutes',
    'ageRating',
    'releaseDate',
    'trailerUrl',
    'genres',
    ...draft.credits.flatMap((c) => [`credit.${c.key}.name`, `credit.${c.key}.character`]),
    'posterUrl',
    'backdropUrl',
  ];
}

/** Each wrong field's error, as an admin translation key (some carry a value after `|`). */
export function filmProblems(draft: FilmDraft): Record<string, string> {
  const found: Record<string, string | null> = {};
  for (const l of LOCALES) {
    const { title, synopsis } = draft.texts[l];
    found[`text.${l}.title`] =
      l === 'en' ? requiredText(TITLE_MAX)(title) : longest(TITLE_MAX)(title);
    found[`text.${l}.synopsis`] = longest(SYNOPSIS_MAX_LENGTH)(synopsis);
  }
  found.originalTitle = requiredText(TITLE_MAX)(draft.originalTitle);
  found.originalLanguage = /^[a-z]{2}$/.test(draft.originalLanguage) ? null : 'film.error.language';
  found.year = wholeBetween(1888, 2100, 'film.error.year')(draft.year);
  found.runtimeMinutes = wholeBetween(1, 600, 'film.error.runtime')(draft.runtimeMinutes);
  found.ageRating = draft.ageRating ? null : 'film.error.age';
  found.releaseDate = isoDateSchema.safeParse(draft.releaseDate).success
    ? null
    : 'film.error.releaseDate';
  found.genres = draft.genres.length <= MAX_GENRES ? null : 'film.error.genres';
  for (const credit of draft.credits) {
    found[`credit.${credit.key}.name`] = requiredText(NAME_MAX)(credit.name);
    found[`credit.${credit.key}.character`] =
      credit.role === 'cast' ? longest(NAME_MAX)(credit.character) : null;
  }
  for (const link of ['trailerUrl', 'posterUrl', 'backdropUrl'] as const) {
    found[link] = isLink(draft[link]) ? null : 'film.error.link';
  }
  return Object.fromEntries(
    Object.entries(found).filter((entry): entry is [string, string] => entry[1] !== null),
  );
}

const orNull = (value: string) => (value.trim() === '' ? null : value.trim());

/**
 * The request body of a right draft. People go in the contract's order: crew first, then the cast,
 * each in the order typed.
 */
export function filmInput(draft: FilmDraft): FilmInput {
  const credits = [
    ...draft.credits.filter((c) => c.role !== 'cast'),
    ...draft.credits.filter((c) => c.role === 'cast'),
  ].map((c) => ({
    role: c.role,
    name: c.name.trim(),
    character: c.role === 'cast' ? orNull(c.character) : null,
  }));
  const text = (l: Locale) => ({
    title: draft.texts[l].title.trim(),
    synopsis: draft.texts[l].synopsis.trim(),
  });
  if (!draft.ageRating) throw new Error('The age rating is checked before sending');
  return {
    originalTitle: draft.originalTitle.trim(),
    originalLanguage: draft.originalLanguage,
    year: Number(draft.year.trim()),
    releaseDate: draft.releaseDate,
    runtimeMinutes: Number(draft.runtimeMinutes.trim()),
    ageRating: draft.ageRating,
    genres: draft.genres,
    texts: { fr: text('fr'), ar: text('ar'), en: text('en'), de: text('de') },
    credits,
    posterUrl: orNull(draft.posterUrl),
    backdropUrl: orNull(draft.backdropUrl),
    trailerUrl: orNull(draft.trailerUrl),
    isPublished: draft.isPublished,
  };
}

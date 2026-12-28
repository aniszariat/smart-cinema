/** Small reusable schemas for the shapes every endpoint shares (docs/02 §4.5, docs/03 §1). */
import { z } from 'zod';

/** Every table has a uuid primary key. */
export const idSchema = z.uuid();

/** URL-safe identifier, e.g. `pathe-azur-city` or `inception-2010`. */
export const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, digits and single hyphens');

/** ISO 8601 date-time with an offset, as the API sends every time. */
export const isoDateTimeSchema = z.iso.datetime({ offset: true });

/** Calendar date (YYYY-MM-DD), e.g. a showtime day in Africa/Tunis. */
export const isoDateSchema = z.iso.date();

/** Money is whole Tunisian dinars: never floats (docs/02 §4.5). */
export const priceTndSchema = z.number().int().positive();

/** A sum of prices, which can be 0 (for example a checkout whose seats were all released). */
export const totalTndSchema = z.number().int().nonnegative();

/** Two-letter ISO 639-1 code, e.g. `en` (films.original_language, showtimes.audio_language). */
export const languageCodeSchema = z.string().regex(/^[a-z]{2}$/, 'Use a two-letter language code');

/** An image or video address: absolute, or a path on the API's own host such as `/media/…`. */
export const mediaUrlSchema = z
  .string()
  .min(1)
  .max(2048)
  .refine((value) => value.startsWith('/') || /^https?:\/\//.test(value), {
    error: 'Use an absolute URL or a path starting with /',
  });

/** A text in every interface language. */
export const localizedTextSchema = z.object({
  fr: z.string(),
  ar: z.string(),
  en: z.string(),
  de: z.string(),
});
export type LocalizedText = z.infer<typeof localizedTextSchema>;

/**
 * A query parameter that can repeat, e.g. `?genre=drama&genre=comedy`. One value becomes a
 * one-item list, so the parsed result is always an array.
 */
export function queryListSchema<T extends z.ZodType>(item: T) {
  return z
    .union([item, z.array(item)])
    .transform((value): z.output<T>[] =>
      Array.isArray(value) ? (value as z.output<T>[]) : [value as z.output<T>],
    );
}

/**
 * Turns a query string into the object the query schemas read: a key that appears once is a string,
 * a repeated key is an array. Used by the API and the mock API before validating a request.
 */
export function searchParamsToObject(params: URLSearchParams): Record<string, string | string[]> {
  const result: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    result[key] = values.length === 1 ? (values[0] ?? '') : values;
  }
  return result;
}

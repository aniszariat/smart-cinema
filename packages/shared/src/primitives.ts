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

/** A text in every interface language. */
export const localizedTextSchema = z.object({
  fr: z.string(),
  ar: z.string(),
  en: z.string(),
  de: z.string(),
});
export type LocalizedText = z.infer<typeof localizedTextSchema>;

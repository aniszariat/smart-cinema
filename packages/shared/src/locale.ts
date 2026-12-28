/**
 * Choosing the language of API answers (docs/02 §4.5). The web app sends the interface language in
 * the Accept-Language header; texts stored in several languages fall back to English, then French.
 */
import { DEFAULT_LOCALE, FALLBACK_CONTENT_LOCALE, isLocale, type Locale } from './constants';

/**
 * Reads an Accept-Language header such as `ar-TN,ar;q=0.9,en;q=0.5` and returns the supported
 * language the client prefers most, or French when none matches.
 */
export function localeFromHeader(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const ranked = header
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const weight = q === undefined ? 1 : Number(q.slice(2));
      return { language: tag.trim().toLowerCase().split('-')[0], weight, index };
    })
    .filter((entry) => Number.isFinite(entry.weight) && entry.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  return ranked.map((entry) => entry.language).find(isLocale) ?? DEFAULT_LOCALE;
}

/** The text in `locale`, else English (BR-16), else French, else the first language present. */
export function pickLocalized(text: Partial<Record<Locale, string>>, locale: Locale): string {
  return (
    text[locale] ??
    text[FALLBACK_CONTENT_LOCALE] ??
    text[DEFAULT_LOCALE] ??
    Object.values(text)[0] ??
    ''
  );
}

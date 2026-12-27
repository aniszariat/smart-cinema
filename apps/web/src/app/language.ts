import { DEFAULT_LOCALE, isLocale, type Locale } from '@smart-cinema/shared';

/**
 * The language `/` redirects to: the first supported browser language, otherwise French
 * (docs/02 §8.1). F1 puts the language the visitor last chose first.
 */
export function detectLanguage(browserLanguages: readonly string[] = navigator.languages): Locale {
  for (const tag of browserLanguages) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

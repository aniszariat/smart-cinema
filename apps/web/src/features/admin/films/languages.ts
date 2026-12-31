import { LOCALES, type Locale, type TranslationsDone } from '@smart-cinema/shared';

import { formatList } from '../../../lib/format';

/** A language's name in the page language, as it reads inside a sentence: "Arabic", "arabe". */
export function languageIn(code: string, lang: Locale): string {
  return new Intl.DisplayNames([lang], { type: 'language' }).of(code) ?? code;
}

/** The same name to start a line or label an option: "Arabic", "Arabe". */
export function languageLabel(code: string, lang: Locale): string {
  const name = languageIn(code, lang);
  return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
}

/** The interface languages without a title and a synopsis, named in the page language. */
export function missingLanguages(done: TranslationsDone, lang: Locale): string {
  return formatList(
    LOCALES.filter((l) => !done[l]).map((l) => languageIn(l, lang)),
    lang,
  );
}

/** Original languages offered by the film form; a film's own is added when it isn't listed. */
export const ORIGINAL_LANGUAGES = [
  'en',
  'fr',
  'ar',
  'de',
  'es',
  'it',
  'pt',
  'ja',
  'ko',
  'zh',
  'hi',
  'ru',
  'tr',
  'fa',
  'sv',
  'da',
  'nl',
  'pl',
] as const;

/**
 * Translations (docs/06 §7). Every interface string goes through i18next in the 4 languages,
 * with each language's plural forms (six in Arabic). `npm run check:i18n` checks that the 4 files
 * have the same keys, plural forms and placeholders.
 */
import { DEFAULT_LOCALE, isLocale, LOCALES } from '@smart-cinema/shared';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import ar from './locales/ar.json';
import de from './locales/de.json';
import en from './locales/en.json';
import fr from './locales/fr.json';

export const resources = {
  fr: { translation: fr },
  ar: { translation: ar },
  en: { translation: en },
  de: { translation: de },
} as const;

function languageAtStart() {
  const first = typeof location === 'undefined' ? undefined : location.pathname.split('/')[1];
  return isLocale(first) ? first : DEFAULT_LOCALE;
}

void i18n.use(initReactI18next).init({
  resources,
  // The URL's language from the first render; LanguageLayout follows it afterwards.
  lng: languageAtStart(),
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: LOCALES,
  interpolation: { escapeValue: false }, // React already escapes
  returnNull: false,
});

export default i18n;

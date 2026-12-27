/**
 * Translations (docs/06). Every interface string goes through i18next in the 4 languages.
 * F1 adds the language switcher, plurals for Arabic and the translation-key check script.
 */
import { DEFAULT_LOCALE, LOCALES } from '@smart-cinema/shared';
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

void i18n.use(initReactI18next).init({
  resources,
  lng: DEFAULT_LOCALE,
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: LOCALES,
  interpolation: { escapeValue: false }, // React already escapes
  returnNull: false,
});

export default i18n;

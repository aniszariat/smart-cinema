import { DEFAULT_LOCALE, isLocale, LOCALES, type Locale, updateMe } from '@smart-cinema/shared';
import { useLocation, useNavigate, useParams } from 'react-router';

import { useAuth } from '../features/auth/authContext';
import { apiRequest } from '../lib/api';
import { saveLanguage, savedLanguage } from './preferences';

/**
 * The language `/` redirects to (docs/02 §8.1): the one the visitor last picked, else the first
 * supported browser language, else French.
 */
export function detectLanguage(
  browserLanguages: readonly string[] = navigator.languages,
  saved: Locale | undefined = savedLanguage(),
): Locale {
  if (saved) return saved;
  for (const tag of browserLanguages) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

/** The language at the start of a path (`/ar/films` → `ar`), if it is one. */
export function languageOfPath(pathname: string): Locale | undefined {
  const first = pathname.split('/')[1];
  return isLocale(first) ? first : undefined;
}

/** The same page in another language: `/fr/films/dune` → `/ar/films/dune`. */
export function pathInLanguage(pathname: string, lang: Locale): string {
  const parts = pathname.split('/');
  parts[1] = lang;
  return parts.join('/');
}

/**
 * A language's name in that language ("Français", "العربية", "English", "Deutsch"), so each
 * visitor finds their own whatever the page language. From Intl, not the translation files.
 */
export function languageName(lang: Locale): string {
  const name = new Intl.DisplayNames([lang], { type: 'language' }).of(lang) ?? lang;
  return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
}

export const LANGUAGES: readonly Locale[] = LOCALES;

/** The page language. Only for components under `/:lang`, where LanguageLayout checked it. */
export function useLocale(): Locale {
  const { lang } = useParams();
  return isLocale(lang) ? lang : DEFAULT_LOCALE;
}

/** Opens the current page in another language and remembers the choice. */
export function useSwitchLanguage(): (lang: Locale) => void {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  return (lang) => {
    saveLanguage(lang);
    // Signed in, the choice is saved to the profile too: emails then come in this language.
    if (user && user.language !== lang) {
      apiRequest(updateMe, { body: { language: lang } }).then(setUser, () => undefined);
    }
    void navigate(`${pathInLanguage(location.pathname, lang)}${location.search}${location.hash}`);
  };
}

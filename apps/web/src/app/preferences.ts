import { isLocale, type Locale, type Theme } from '@smart-cinema/shared';
import { useSyncExternalStore } from 'react';

/**
 * The visitor's own choices, kept in this browser: theme, language and cinema (docs/02 §8.2). Signed-in
 * customers also get theme and language saved in their profile (see AuthProvider). `public/boot.js` reads the same keys
 * before the app starts, so the first paint already has the right theme.
 */
export const THEME_KEY = 'sc-theme';
export const LANGUAGE_KEY = 'sc-lang';
/** The cinema the visitor last picked (docs/01 C-04): the film page and the home page start there. */
export const CINEMA_KEY = 'sc-cinema';

export type { Theme };

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked: choices last for this page only
  }
}

function write(key: string, value: string | undefined): void {
  try {
    if (value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage blocked: nothing to do
  }
}

/* ---------- Theme ---------- */

const themeListeners = new Set<() => void>();

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  write(THEME_KEY, theme);
  for (const listener of themeListeners) listener();
}

/** Called after every theme change, from any toggle. */
export function subscribeTheme(listener: () => void): () => void {
  themeListeners.add(listener);
  return () => themeListeners.delete(listener);
}

/** The theme on <html> (dark by default), and a way to change it. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const theme = useSyncExternalStore(subscribeTheme, currentTheme, (): Theme => 'dark');
  return [theme, setTheme];
}

/* ---------- Language ---------- */

/** The language the visitor last picked with the language switcher. */
export function savedLanguage(): Locale | undefined {
  const value = read(LANGUAGE_KEY);
  return isLocale(value) ? value : undefined;
}

export function saveLanguage(lang: Locale): void {
  write(LANGUAGE_KEY, lang);
}

/* ---------- Cinema ---------- */

/** Slug of the cinema the visitor last picked, if any. */
export function savedCinema(): string | undefined {
  return read(CINEMA_KEY) ?? undefined;
}

/** Remembers a cinema, or forgets it when the visitor picks "All cinemas". */
export function saveCinema(slug: string | undefined): void {
  write(CINEMA_KEY, slug);
}

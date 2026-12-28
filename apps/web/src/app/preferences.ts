import { isLocale, type Locale } from '@smart-cinema/shared';
import { useSyncExternalStore } from 'react';

/**
 * The visitor's own choices, kept in this browser: theme and language (docs/02 §8.2). Signed-in
 * customers also get them saved in their profile (phase F2). `public/boot.js` reads the same keys
 * before the app starts, so the first paint already has the right theme.
 */
export const THEME_KEY = 'sc-theme';
export const LANGUAGE_KEY = 'sc-lang';

export type Theme = 'dark' | 'light';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked: choices last for this page only
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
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

function subscribeTheme(listener: () => void): () => void {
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

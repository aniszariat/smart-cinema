import { readFileSync } from 'node:fs';

/**
 * The app's own translation files, so a test finds each label in its language and also checks
 * that every step is translated: the customer site, the back office and the ticket scanner.
 */

export const LANGS = ['fr', 'ar', 'en', 'de'] as const;
export type Lang = (typeof LANGS)[number];

export interface Messages {
  [key: string]: string | Messages;
}

export function messages(lang: Lang, set?: 'admin' | 'scanner'): Messages {
  const folder = set ? `${set}/` : '';
  const url = new URL(`../src/i18n/locales/${folder}${lang}.json`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')) as Messages;
}

/** A translation with its {{values}} filled in. */
export function text(all: Messages, key: string, values: Record<string, string> = {}): string {
  const found = key.split('.').reduce<string | Messages | undefined>((node, part) => {
    return typeof node === 'object' ? node[part] : undefined;
  }, all);
  if (typeof found !== 'string') throw new Error(`No translation for ${key}`);
  return found.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? `{{${name}}}`);
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A translation whose {{values}} may be anything, as a whole-text pattern. */
export function pattern(all: Messages, key: string): RegExp {
  const parts = text(all, key).split(/\{\{\w+\}\}/);
  return new RegExp(`^${parts.map(escapeRegExp).join('.+')}$`);
}

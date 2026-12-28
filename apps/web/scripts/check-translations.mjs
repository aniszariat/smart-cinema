// Checks the 4 translation files against each other (docs/06 §7): the same keys, every plural form
// each language needs (Intl.PluralRules: six in Arabic), the same {{placeholders}}, no empty text.
// Run with `npm run check:i18n`; exits with code 1 and a list of problems when something is off.
import { readFileSync } from 'node:fs';

const LANGUAGES = ['fr', 'ar', 'en', 'de'];
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const PLACEHOLDER = /\{\{\s*([\w.]+)[^}]*\}\}/g;

/** { 'a.b': 'text' } from nested JSON. */
function flatten(object, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(object)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object') flatten(value, path, out);
    else out[path] = value;
  }
  return out;
}

function placeholders(text) {
  return new Set([...String(text).matchAll(PLACEHOLDER)].map((match) => match[1]));
}

const problems = [];
/** language → base key → { forms: Map<form, text> | null (not plural), text } */
const entries = {};

for (const lang of LANGUAGES) {
  const file = new URL(`../src/i18n/locales/${lang}.json`, import.meta.url);
  const flat = flatten(JSON.parse(readFileSync(file, 'utf8')));
  const byBase = new Map();
  for (const [key, text] of Object.entries(flat)) {
    if (typeof text !== 'string' || text.trim() === '') problems.push(`${lang}: "${key}" is empty`);
    const match = PLURAL_SUFFIX.exec(key);
    const base = match ? key.slice(0, match.index) : key;
    const entry = byBase.get(base) ?? { forms: match ? new Map() : null, text: undefined };
    if (match) {
      if (!entry.forms) problems.push(`${lang}: "${base}" is both a plain text and a plural`);
      else entry.forms.set(match[1], text);
    } else {
      if (entry.forms) problems.push(`${lang}: "${base}" is both a plain text and a plural`);
      entry.text = text;
    }
    byBase.set(base, entry);
  }
  entries[lang] = byBase;
}

const allKeys = new Set(LANGUAGES.flatMap((lang) => [...entries[lang].keys()]));
for (const key of [...allKeys].sort()) {
  const present = LANGUAGES.filter((lang) => entries[lang].has(key));
  const missing = LANGUAGES.filter((lang) => !entries[lang].has(key));
  if (missing.length) {
    problems.push(`"${key}" is missing in ${missing.join(', ')}`);
    continue;
  }
  const isPlural = present.some((lang) => entries[lang].get(key).forms);
  const variables = new Map();
  for (const lang of LANGUAGES) {
    const entry = entries[lang].get(key);
    if (isPlural) {
      const needed = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;
      const forms = entry.forms ?? new Map();
      for (const form of needed) {
        if (!forms.has(form)) problems.push(`${lang}: "${key}_${form}" is missing`);
      }
      for (const form of forms.keys()) {
        if (!needed.includes(form))
          problems.push(`${lang}: "${key}_${form}" is not a plural form of ${lang}`);
      }
      // Some forms spell the number out ("تقييمان"), so the forms together carry the placeholders.
      const union = new Set([...forms.values()].flatMap((text) => [...placeholders(text)]));
      variables.set(lang, union);
    } else {
      variables.set(lang, placeholders(entry.text));
    }
  }
  const reference = [...variables.get('en')].sort().join(', ');
  for (const lang of LANGUAGES) {
    const own = [...variables.get(lang)].sort().join(', ');
    if (own !== reference) {
      problems.push(
        `${lang}: "${key}" uses {{${own || '–'}}}, English uses {{${reference || '–'}}}`,
      );
    }
  }
}

if (problems.length) {
  console.error(`Translation check failed (${problems.length}):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Translations OK: ${allKeys.size} keys in ${LANGUAGES.join(', ')}.`);

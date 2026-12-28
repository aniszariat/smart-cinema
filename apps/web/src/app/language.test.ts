import { describe, expect, it } from 'vitest';

import { detectLanguage, languageName, languageOfPath, pathInLanguage } from './language';

describe('detectLanguage', () => {
  it('picks the first supported browser language', () => {
    expect(detectLanguage(['es-ES', 'ar-TN', 'fr'], undefined)).toBe('ar');
    expect(detectLanguage(['de-CH'], undefined)).toBe('de');
  });

  it('falls back to French', () => {
    expect(detectLanguage(['es', 'it'], undefined)).toBe('fr');
    expect(detectLanguage([], undefined)).toBe('fr');
  });

  it('puts the language the visitor last picked first', () => {
    expect(detectLanguage(['de-DE'], 'ar')).toBe('ar');
  });
});

describe('language paths', () => {
  it('reads and replaces the language at the start of a path', () => {
    expect(languageOfPath('/ar/films/dune')).toBe('ar');
    expect(languageOfPath('/films')).toBeUndefined();
    expect(pathInLanguage('/fr/films/dune-part-two-2024', 'de')).toBe(
      '/de/films/dune-part-two-2024',
    );
    expect(pathInLanguage('/fr', 'ar')).toBe('/ar');
  });

  it('names each language in that language', () => {
    expect(['fr', 'ar', 'en', 'de'].map((l) => languageName(l as 'fr'))).toEqual([
      'Français',
      'العربية',
      'English',
      'Deutsch',
    ]);
  });
});

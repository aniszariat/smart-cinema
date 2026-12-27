import { describe, expect, it } from 'vitest';

import { detectLanguage } from './language';

describe('detectLanguage', () => {
  it('picks the first supported browser language', () => {
    expect(detectLanguage(['es-ES', 'ar-TN', 'fr'])).toBe('ar');
    expect(detectLanguage(['de-CH'])).toBe('de');
  });

  it('falls back to French', () => {
    expect(detectLanguage(['es', 'it'])).toBe('fr');
    expect(detectLanguage([])).toBe('fr');
  });
});

/**
 * Lowercase without accents or Arabic vowel marks, for search: "Créteil", "creteil" and "CRETEIL"
 * match (accents and case are ignored, docs/02 §6).
 */
export function normalizeForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

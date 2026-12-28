/** Lowercase without accents or Arabic vowel marks, for search (accents and case are ignored). */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

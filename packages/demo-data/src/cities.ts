/** Cities of the demo cinemas, named in the 4 languages (docs/03 §3, `cities`). */
import type { DemoCity } from './types';

export const CITIES: readonly DemoCity[] = [
  { slug: 'tunis', name: { fr: 'Tunis', ar: 'تونس', en: 'Tunis', de: 'Tunis' } },
  { slug: 'ariana', name: { fr: 'Ariana', ar: 'أريانة', en: 'Ariana', de: 'Ariana' } },
  { slug: 'ben-arous', name: { fr: 'Ben Arous', ar: 'بن عروس', en: 'Ben Arous', de: 'Ben Arous' } },
  { slug: 'carthage', name: { fr: 'Carthage', ar: 'قرطاج', en: 'Carthage', de: 'Karthago' } },
  { slug: 'sousse', name: { fr: 'Sousse', ar: 'سوسة', en: 'Sousse', de: 'Sousse' } },
];

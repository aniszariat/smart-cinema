/** Genres used by the demo films, translated in the 4 interface languages. */
import type { DemoGenre } from './types';

export const GENRES: readonly DemoGenre[] = [
  {
    slug: 'sci-fi',
    name: { fr: 'Science-fiction', ar: 'خيال علمي', en: 'Sci-fi', de: 'Science-Fiction' },
  },
  { slug: 'thriller', name: { fr: 'Thriller', ar: 'إثارة', en: 'Thriller', de: 'Thriller' } },
  { slug: 'drama', name: { fr: 'Drame', ar: 'دراما', en: 'Drama', de: 'Drama' } },
  { slug: 'action', name: { fr: 'Action', ar: 'أكشن', en: 'Action', de: 'Action' } },
  { slug: 'crime', name: { fr: 'Policier', ar: 'جريمة', en: 'Crime', de: 'Krimi' } },
  { slug: 'history', name: { fr: 'Historique', ar: 'تاريخي', en: 'History', de: 'Historie' } },
  { slug: 'adventure', name: { fr: 'Aventure', ar: 'مغامرة', en: 'Adventure', de: 'Abenteuer' } },
  {
    slug: 'musical',
    name: { fr: 'Comédie musicale', ar: 'استعراضي', en: 'Musical', de: 'Musical' },
  },
  { slug: 'romance', name: { fr: 'Romance', ar: 'رومانسي', en: 'Romance', de: 'Romantik' } },
  { slug: 'music', name: { fr: 'Musique', ar: 'موسيقى', en: 'Music', de: 'Musik' } },
  { slug: 'comedy', name: { fr: 'Comédie', ar: 'كوميديا', en: 'Comedy', de: 'Komödie' } },
  { slug: 'fantasy', name: { fr: 'Fantastique', ar: 'فانتازيا', en: 'Fantasy', de: 'Fantasy' } },
  { slug: 'horror', name: { fr: 'Horreur', ar: 'رعب', en: 'Horror', de: 'Horror' } },
  { slug: 'mystery', name: { fr: 'Mystère', ar: 'غموض', en: 'Mystery', de: 'Mystery' } },
  {
    slug: 'animation',
    name: { fr: 'Animation', ar: 'رسوم متحركة', en: 'Animation', de: 'Animation' },
  },
  { slug: 'family', name: { fr: 'Famille', ar: 'عائلي', en: 'Family', de: 'Familie' } },
];

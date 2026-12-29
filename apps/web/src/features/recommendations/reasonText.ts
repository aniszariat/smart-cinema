import type { Locale, RecommendationReason } from '@smart-cinema/shared';
import type { TFunction } from 'i18next';

/**
 * The sentence for a recommendation's reason (docs/05 §A4), in the visitor's language. The server
 * sends the reason's kind and names; the words are the web app's.
 */
export function reasonText(reason: RecommendationReason, t: TFunction, lang: Locale): string {
  switch (reason.kind) {
    case 'watchlist':
      return reason.cinema
        ? t('reason.watchlistAt', { cinema: reason.cinema })
        : t('reason.watchlist');
    case 'similar_watched':
      return t('reason.watched', { film: reason.film });
    case 'similar_rated':
      return t('reason.rated', { film: reason.film, n: reason.stars });
    case 'director':
      return t('reason.director', { director: reason.director, film: reason.film });
    case 'genre':
      // "Because you like sci-fi": genre names read as common nouns in French and English.
      return t('reason.genre', {
        genre: lang === 'fr' || lang === 'en' ? reason.genre.toLocaleLowerCase(lang) : reason.genre,
      });
    case 'popular':
      return reason.cinema
        ? t('home.popularAt', { cinema: reason.cinema })
        : t('home.popularReason');
    case 'quality':
      return t('home.highlyRated');
    case 'similar':
      return t('reason.similar', { film: reason.film });
  }
}

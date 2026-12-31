import type { Showtime } from '@smart-cinema/shared';
import type { TFunction } from 'i18next';

/**
 * A showtime's language version (docs/01 C-04): a short badge ("VOSTFR", "VF") and its meaning
 * ("Original version, French subtitles"). Showings in Tunisia are subtitled or dubbed in French; other
 * combinations get the plain "original" or "dubbed" wording.
 */
export function versionLabels(
  showtime: Pick<Showtime, 'version' | 'audioLanguage' | 'subtitleLanguage'>,
  t: TFunction,
): { short: string; long: string } {
  if (showtime.version === 'original') {
    return showtime.subtitleLanguage === 'fr'
      ? { short: t('version.vostfr'), long: t('version.vostfrLong') }
      : { short: t('version.original'), long: t('version.originalLong') };
  }
  return showtime.audioLanguage === 'fr'
    ? { short: t('version.vf'), long: t('version.vfLong') }
    : { short: t('version.dubbed'), long: t('version.dubbedLong') };
}

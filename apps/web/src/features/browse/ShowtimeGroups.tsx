import type { Showtime } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Badge } from '../../components/Badge';
import { Icon } from '../../components/Icon';
import { useLocale } from '../../app/language';
import { formatPrice, formatTime } from '../../lib/format';
import { versionLabels } from './versions';

/** Time chips grouped by format and language version, as on the film and cinema pages. */
export function ShowtimeGroups({ showtimes }: { showtimes: readonly Showtime[] }) {
  const { t } = useTranslation();
  const groups = new Map<string, Showtime[]>();
  for (const showtime of showtimes) {
    const key = [
      showtime.format,
      showtime.version,
      showtime.audioLanguage,
      showtime.subtitleLanguage,
    ].join('|');
    groups.set(key, [...(groups.get(key) ?? []), showtime]);
  }
  return (
    <div className="grid gap-3.5">
      {[...groups.values()].map((group) => {
        const first = group[0];
        if (!first) return null;
        const version = versionLabels(first, t);
        return (
          <div key={first.id}>
            <p className="mb-2 flex flex-wrap items-center gap-1.5 text-small text-muted">
              <Badge variant="solid">{first.format}</Badge>
              <Badge title={version.long}>{version.short}</Badge>
              <span>{version.long}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {group.map((showtime) => (
                <TimeChip key={showtime.id} showtime={showtime} versionLabel={version.long} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** One showtime: time, starting price and the "almost full" tag; opens the seat map. */
function TimeChip({ showtime, versionLabel }: { showtime: Showtime; versionLabel: string }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const time = formatTime(showtime.startsAt, lang);
  const price = formatPrice(showtime.fromPriceTnd, lang);
  const label = [
    t('showtime.label', { time, format: showtime.format, version: versionLabel, price }),
    showtime.almostFull ? t('showtime.almostFull') : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Link
      to={`/${lang}/showtimes/${showtime.id}/seats`}
      aria-label={label}
      className="grid min-w-24 gap-0.5 rounded-control border border-border-strong bg-bg px-3 py-2 text-text no-underline hover:border-text hover:bg-hover"
    >
      <span className="num text-lg leading-tight font-semibold">{time}</span>
      <span className="text-caption text-muted">{t('showtime.from', { price })}</span>
      {showtime.almostFull && (
        <span className="inline-flex items-center gap-1 text-caption font-medium text-warning">
          <Icon name="alert" size={14} />
          {t('showtime.almostFull')}
        </span>
      )}
    </Link>
  );
}

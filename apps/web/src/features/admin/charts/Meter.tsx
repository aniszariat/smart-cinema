import { ALMOST_FULL_SHARE } from '@smart-cinema/shared';

import { cx } from '../../../components/cx';
import { Icon } from '../../../components/Icon';
import { useAdminT } from '../i18n';

/** A short bar for a share between 0 and 1, drawn on a track. Decorative: the number is written. */
export function Meter({
  share,
  tone = 'brand',
  className = 'w-16',
}: {
  share: number;
  tone?: 'brand' | 'warning';
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx('block h-2 flex-none rounded-[4px] bg-hover', className)}
    >
      <span
        className={cx('block h-2 rounded-[4px]', tone === 'warning' ? 'bg-warning' : 'bg-brand')}
        style={{ width: `${Math.min(Math.max(share, 0), 1) * 100}%` }}
      />
    </span>
  );
}

/** How full a showtime is: a bar, "286 / 312", and "Almost full" (as customers see it) when it is. */
export function ShowtimeFill({ booked, capacity }: { booked: number; capacity: number }) {
  const { t } = useAdminT();
  const almostFull = capacity - booked < capacity * ALMOST_FULL_SHARE;
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <Meter share={booked / capacity} tone={almostFull ? 'warning' : 'brand'} />
      <span className="tabular-nums">{t('table.bookedOf', { booked, capacity })}</span>
      {almostFull && (
        <span className="inline-flex items-center gap-1 rounded-full border border-warning px-2 py-0.5 text-caption text-warning">
          <Icon name="alert" size={12} />
          {t('showtime.almostFull', { ns: 'translation' })}
        </span>
      )}
    </div>
  );
}

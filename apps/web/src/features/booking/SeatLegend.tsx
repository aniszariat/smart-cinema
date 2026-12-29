import type { SeatMapStatus } from '@smart-cinema/shared';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';

import { cx } from '../../components/cx';
import { SeatIcon } from './SeatMap';
import { coupleDivider, SEAT_COLOURS, seatShape } from './seatStyles';

type LegendKey = 'available' | 'mine' | 'held' | 'booked' | 'blocked' | 'couple';

const ITEMS: { key: LegendKey; status: SeatMapStatus; couple?: boolean }[] = [
  { key: 'available', status: 'available' },
  { key: 'mine', status: 'mine' },
  { key: 'held', status: 'held' },
  { key: 'booked', status: 'booked' },
  { key: 'blocked', status: 'blocked' },
  { key: 'couple', status: 'available', couple: true },
];

/** What each seat look means; never colour alone (docs/06 §2). */
export function SeatLegend() {
  const { t } = useTranslation();
  return (
    <ul
      aria-label={t('seats.legendLabel')}
      className="mt-2 flex list-none flex-wrap justify-center gap-x-5 gap-y-2.5 p-0 text-small text-muted"
    >
      {ITEMS.map(({ key, status, couple }) => (
        <li key={key} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            dir="ltr"
            className={cx(seatShape, SEAT_COLOURS[status], couple && coupleDivider)}
            style={
              {
                '--seat': '20px',
                width: couple ? 'calc(var(--seat) * 2.22)' : 'var(--seat)',
                height: 'var(--seat)',
              } as CSSProperties
            }
          >
            <SeatIcon status={status} />
          </span>
          {t(`seats.legend.${key}`)}
        </li>
      ))}
    </ul>
  );
}

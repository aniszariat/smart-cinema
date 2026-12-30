import type { Seat } from '@smart-cinema/shared';
import { useRef, useState } from 'react';

import { SeatMap } from '../../../booking/SeatMap';
import { buildSeatGrid, fittedSeatSize } from '../../../booking/seatGrid';
import { useElementWidth } from '../../../booking/zoom';
import { useAdminT } from '../../i18n';
import { layoutBody, seatsOf, type Draft } from './draft';

const NO_SEATS_LOST: ReadonlySet<string> = new Set();

/**
 * The draft as customers will see it (docs/01 AD-03): the real seat map, every seat free. Picking
 * seats only tries the map out; nothing is held.
 */
export function LayoutPreview({ draft }: { draft: Draft }) {
  const { t } = useAdminT();
  const wrapper = useRef<HTMLDivElement>(null);
  const width = useElementWidth(wrapper);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  if (seatsOf(draft).length === 0) {
    return <p className="py-10 text-center text-muted">{t('layout.previewEmpty')}</p>;
  }
  const body = layoutBody(draft);
  const seats: Seat[] = body.seats.map((seat) => ({
    ...seat,
    id: `${String(seat.gridRow)}:${String(seat.gridCol)}`,
    capacity: seat.type === 'couple' ? 2 : 1,
    status: 'available',
  }));
  const grid = buildSeatGrid({
    showtimeId: 'preview',
    rows: body.rows,
    columns: body.columns,
    seats,
  });
  return (
    <div className="grid gap-3">
      <p className="text-caption text-muted">{t('layout.previewNote')}</p>
      <div ref={wrapper} className="overflow-auto pt-2 pb-3 [scrollbar-width:thin]">
        <SeatMap
          grid={grid}
          seatSize={width === null ? 24 : fittedSeatSize(grid, width)}
          statusOf={(seat) => (picked.has(seat.id) ? 'mine' : 'available')}
          onToggle={(seat) => {
            setPicked((current) => {
              const next = new Set(current);
              if (!next.delete(seat.id)) next.add(seat.id);
              return next;
            });
          }}
          lost={NO_SEATS_LOST}
        />
      </div>
    </div>
  );
}

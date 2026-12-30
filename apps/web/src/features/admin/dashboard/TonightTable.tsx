import { getPlanner, type Locale } from '@smart-cinema/shared';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { useLocale } from '../../../app/language';
import { cx } from '../../../components/cx';
import { apiRequest } from '../../../lib/api';
import { formatTime } from '../../../lib/format';
import { ShowtimeFill } from '../charts/Meter';
import { useAdminT } from '../i18n';
import { adminKey } from '../queries';
import { useAdminScope } from '../scope';
import { Loaded } from '../shell/Loaded';
import { Panel } from '../shell/Panel';
import { cellClass, headCellClass, tableClass, tableScrollClass } from '../shell/table';

/** Showtimes listed: the next ones still to start today. */
const NEXT_SHOWS = 8;

/** Today's showtimes in scope, as the planner has them; refreshed every minute as shows start. */
const todayQuery = (language: Locale, date: string, cinemaId?: string) =>
  queryOptions({
    queryKey: adminKey('showtimes', 'day', language, date, cinemaId ?? 'all'),
    queryFn: ({ signal }) =>
      apiRequest(getPlanner, {
        query: { date, ...(cinemaId ? { cinemaId } : {}) },
        language,
        signal,
      }),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

/** "Occupancy of tonight's showtimes": the next shows still to start, how full each one is. */
export function TonightTable({ today }: { today: string }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const { cinemaId } = useAdminScope();
  const day = useQuery(todayQuery(lang, today, cinemaId));
  // "Next" as of the last refresh (every minute), so the list stays put between refreshes.
  const now = day.dataUpdatedAt;
  const next = (day.data?.showtimes ?? [])
    .filter((showtime) => showtime.status === 'scheduled' && Date.parse(showtime.startsAt) > now)
    .slice(0, NEXT_SHOWS);
  return (
    <Panel
      title={t('dashboard.tonight')}
      note={cinemaId ? t('dashboard.tonightNoteOne') : t('dashboard.tonightNoteAll')}
      action={
        <Link to="showtimes" className="text-small font-medium text-link hover:underline">
          {t('dashboard.openPlanner')}
        </Link>
      }
      flush
      className="flex-[2_1_35rem]"
    >
      <Loaded
        flush
        query={day}
        isEmpty={() => next.length === 0}
        empty={t('dashboard.noMoreShows')}
      >
        {() => (
          <div className={tableScrollClass}>
            <table className={cx(tableClass, 'min-w-160')}>
              <thead>
                <tr>
                  <th scope="col" className={cx(headCellClass, 'w-[9%]')}>
                    {t('table.time')}
                  </th>
                  <th scope="col" className={cx(headCellClass, 'w-[27%]')}>
                    {t('table.film')}
                  </th>
                  <th scope="col" className={cx(headCellClass, 'w-[26%]')}>
                    {t('table.cinemaScreen')}
                  </th>
                  <th scope="col" className={cx(headCellClass, 'w-[10%]')}>
                    {t('table.format')}
                  </th>
                  <th scope="col" className={cx(headCellClass, 'w-[28%]')}>
                    {t('table.booked')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {next.map((showtime) => (
                  <tr key={showtime.id}>
                    <td className={cx(cellClass, 'font-semibold tabular-nums')}>
                      {formatTime(showtime.startsAt, lang)}
                    </td>
                    <td className={cellClass}>{showtime.film.title}</td>
                    <td className={cx(cellClass, 'text-muted')}>
                      {showtime.cinema.name} · {showtime.screen.name}
                    </td>
                    <td className={cellClass}>{showtime.format}</td>
                    <td className={cellClass}>
                      <ShowtimeFill booked={showtime.bookedPeople} capacity={showtime.capacity} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Loaded>
    </Panel>
  );
}

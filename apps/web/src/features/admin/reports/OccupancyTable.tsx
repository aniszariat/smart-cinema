import { tunisToday, type OccupancyReport, type OccupancyShowtime } from '@smart-cinema/shared';

import { useLocale } from '../../../app/language';
import { cx } from '../../../components/cx';
import { SegmentedControl } from '../../../components/SegmentedControl';
import { formatDay, formatNumber, formatTime } from '../../../lib/format';
import { Meter } from '../charts/Meter';
import { formatPercent } from '../format';
import { useAdminT } from '../i18n';
import {
  cellClass,
  headCellClass,
  numberCellClass,
  numberHeadClass,
  tableClass,
  tableScrollClass,
} from '../shell/table';

export type OccupancyGroup = 'cinema' | 'film' | 'screen' | 'showtime';

/** The grouping control, shown in the panel's header. One cinema in scope needs no "By cinema". */
export function OccupancyGroups({
  value,
  onChange,
  oneCinema,
}: {
  value: OccupancyGroup;
  onChange: (group: OccupancyGroup) => void;
  oneCinema: boolean;
}) {
  const { t } = useAdminT();
  const groups: OccupancyGroup[] = oneCinema
    ? ['film', 'screen', 'showtime']
    : ['cinema', 'film', 'screen', 'showtime'];
  return (
    <SegmentedControl
      label={t('reports.groupBy')}
      value={value}
      onValueChange={onChange}
      items={groups.map((group) => ({ value: group, label: t(`reports.by.${group}`) }))}
    />
  );
}

/** RP-02: average occupancy per cinema, film or screen with each one's fullest showtime, or the fullest showtimes. */
export function OccupancyTable({
  report,
  group,
}: {
  report: OccupancyReport;
  group: OccupancyGroup;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const when = (showtime: OccupancyShowtime) =>
    `${formatDay(tunisToday(new Date(showtime.startsAt)), lang, { day: 'numeric', month: 'short' })} ${formatTime(showtime.startsAt, lang)}`;
  const fill = (showtime: OccupancyShowtime) => showtime.booked / showtime.capacity;

  const rows =
    group === 'showtime'
      ? report.topShowtimes.map((showtime) => ({
          id: showtime.showtimeId,
          name: [
            showtime.film.title,
            showtime.cinema.name,
            showtime.screen.name,
            when(showtime),
          ].join(' · '),
          showtimes: 1,
          average: fill(showtime),
          detail: t('reports.seatsOf', { booked: showtime.booked, capacity: showtime.capacity }),
        }))
      : (
          {
            cinema: report.byCinema,
            film: report.byFilm,
            screen: report.byScreen,
          } as const
        )[group].map((row) => ({
          id: row.id,
          name: row.name,
          showtimes: row.showtimes,
          average: row.average,
          detail: [
            group === 'film' ? row.fullest.cinema.name : row.fullest.film.title,
            when(row.fullest),
            formatPercent(fill(row.fullest), lang),
          ].join(' · '),
        }));

  return (
    <div className={tableScrollClass}>
      <table className={cx(tableClass, 'min-w-160')}>
        <thead>
          <tr>
            <th scope="col" className={cx(headCellClass, 'w-[38%]')}>
              {t(`reports.col.${group}`)}
            </th>
            <th scope="col" className={cx(numberHeadClass, 'w-[14%]')}>
              {t('reports.col.showtimes')}
            </th>
            <th scope="col" className={cx(headCellClass, 'w-[22%]')}>
              {t('reports.col.average')}
            </th>
            <th scope="col" className={cx(headCellClass, 'w-[26%]')}>
              {group === 'showtime' ? t('reports.col.seats') : t('reports.col.fullest')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className={cx(cellClass, 'font-medium')}>
                {row.name}
              </th>
              <td className={numberCellClass}>{formatNumber(row.showtimes, lang)}</td>
              <td className={cellClass}>
                <div className="flex items-center gap-2.5">
                  <Meter share={row.average} className="w-24" />
                  <span className="tabular-nums">{formatPercent(row.average, lang)}</span>
                </div>
              </td>
              <td className={cx(cellClass, 'text-muted')}>{row.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

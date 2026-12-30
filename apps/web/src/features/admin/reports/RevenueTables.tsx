import type { RevenueReport } from '@smart-cinema/shared';

import { useLocale } from '../../../app/language';
import { cx } from '../../../components/cx';
import { formatNumber } from '../../../lib/format';
import { formatPercent } from '../format';
import { useAdminT } from '../i18n';
import {
  cellClass,
  footCellClass,
  headCellClass,
  numberCellClass,
  numberFootClass,
  numberHeadClass,
  tableClass,
  tableScrollClass,
} from '../shell/table';

/** Films listed one by one; the rest are added up in one row (the approved D3 table). */
const FILMS_SHOWN = 8;

/** RP-01: revenue and tickets per cinema, with each cinema's share and the total. */
export function RevenuePerCinema({ report }: { report: RevenueReport }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const number = (n: number) => formatNumber(n, lang);
  return (
    <div className={tableScrollClass}>
      <table className={tableClass}>
        <thead>
          <tr>
            <th scope="col" className={cx(headCellClass, 'w-[40%]')}>
              {t('reports.col.cinema')}
            </th>
            <th scope="col" className={numberHeadClass}>
              {t('reports.col.tickets')}
            </th>
            <th scope="col" className={numberHeadClass}>
              {t('reports.col.revenue')}
            </th>
            <th scope="col" className={numberHeadClass}>
              {t('reports.col.share')}
            </th>
          </tr>
        </thead>
        <tbody>
          {report.byCinema.map((row) => (
            <tr key={row.cinema.id}>
              <th scope="row" className={cx(cellClass, 'font-medium')}>
                {row.cinema.name}
              </th>
              <td className={numberCellClass}>{number(row.tickets)}</td>
              <td className={numberCellClass}>{number(row.revenueTnd)}</td>
              <td className={numberCellClass}>
                {formatPercent(report.totalTnd ? row.revenueTnd / report.totalTnd : 0, lang, 1)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className={footCellClass}>
              {t('topbar.allCinemas')}
            </th>
            <td className={numberFootClass}>{number(report.tickets)}</td>
            <td className={numberFootClass}>{number(report.totalTnd)}</td>
            <td className={numberFootClass}>{formatPercent(1, lang)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** RP-01: revenue and tickets per film, the most revenue first. */
export function RevenuePerFilm({ report }: { report: RevenueReport }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const number = (n: number) => formatNumber(n, lang);
  const shown = report.byFilm.length > FILMS_SHOWN + 1 ? FILMS_SHOWN : report.byFilm.length;
  const others = report.byFilm.slice(shown);
  return (
    <div className={tableScrollClass}>
      <table className={tableClass}>
        <thead>
          <tr>
            <th scope="col" className={cx(headCellClass, 'w-[52%]')}>
              {t('reports.col.film')}
            </th>
            <th scope="col" className={numberHeadClass}>
              {t('reports.col.tickets')}
            </th>
            <th scope="col" className={numberHeadClass}>
              {t('reports.col.revenue')}
            </th>
          </tr>
        </thead>
        <tbody>
          {report.byFilm.slice(0, shown).map((row) => (
            <tr key={row.film.id}>
              <th scope="row" className={cx(cellClass, 'font-medium')}>
                {row.film.title}
              </th>
              <td className={numberCellClass}>{number(row.tickets)}</td>
              <td className={numberCellClass}>{number(row.revenueTnd)}</td>
            </tr>
          ))}
          {others.length > 0 && (
            <tr>
              <th scope="row" className={cx(cellClass, 'font-medium text-muted')}>
                {t('reports.otherFilms', { count: others.length })}
              </th>
              <td className={numberCellClass}>
                {number(others.reduce((sum, row) => sum + row.tickets, 0))}
              </td>
              <td className={numberCellClass}>
                {number(others.reduce((sum, row) => sum + row.revenueTnd, 0))}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

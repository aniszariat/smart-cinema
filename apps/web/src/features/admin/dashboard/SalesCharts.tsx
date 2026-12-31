import { addDays } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';

import { useLocale } from '../../../app/language';
import { formatNumber, formatPrice } from '../../../lib/format';
import { BarList } from '../charts/BarList';
import { DayColumns } from '../charts/DayColumns';
import { formatPercent } from '../format';
import { useAdminT } from '../i18n';
import { popularReportQuery, revenueReportQuery } from '../reports/queries';
import { useAdminScope } from '../scope';
import { Loaded } from '../shell/Loaded';
import { Panel } from '../shell/Panel';

/** Films in the "Top films" chart. */
const TOP_FILMS = 6;

/**
 * Revenue by cinema over the last 7 days (with every cinema in scope; one cinema has nothing to
 * compare) and revenue per day over the last 14.
 */
export function RevenueCharts({ today }: { today: string }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const { cinemaId } = useAdminScope();
  const week = useQuery({
    ...revenueReportQuery(lang, { from: addDays(today, -6), to: today, cinemaId }),
    enabled: !cinemaId,
  });
  const fortnight = useQuery(
    revenueReportQuery(lang, { from: addDays(today, -13), to: today, cinemaId }),
  );
  return (
    <div className="flex flex-wrap gap-6">
      {!cinemaId && (
        <Panel
          title={t('dashboard.byCinema')}
          note={t('dashboard.byCinemaNote', { unit: t('unit.tnd') })}
          className="flex-[1_1_26rem]"
        >
          <Loaded
            query={week}
            isEmpty={(report) => report.totalTnd === 0}
            empty={t('dashboard.noSales')}
          >
            {(report) => (
              <BarList
                label={t('dashboard.byCinema')}
                bars={report.byCinema.map((row) => ({
                  key: row.cinema.id,
                  label: row.cinema.name,
                  value: row.revenueTnd,
                  display: formatNumber(row.revenueTnd, lang),
                }))}
              />
            )}
          </Loaded>
        </Panel>
      )}
      <Panel
        title={t('dashboard.perDay')}
        note={t('dashboard.perDayNote', { unit: t('unit.tnd') })}
        className="flex-[1_1_26rem]"
      >
        <Loaded query={fortnight}>
          {(report) => (
            <DayColumns
              label={t('dashboard.perDay')}
              today={today}
              days={report.byDay.map((row) => ({ date: row.date, value: row.revenueTnd }))}
              format={(value) => formatPrice(value, lang)}
            />
          )}
        </Loaded>
      </Panel>
    </div>
  );
}

/** Top films and formats by tickets sold over the last 7 days (RP-03). */
export function TicketCharts({ today }: { today: string }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const { cinemaId } = useAdminScope();
  const popular = useQuery(
    popularReportQuery(lang, { from: addDays(today, -6), to: today, cinemaId }),
  );
  return (
    <div className="flex flex-wrap gap-6">
      <Panel
        title={t('dashboard.topFilms')}
        note={t('dashboard.topFilmsNote')}
        className="flex-[1_1_26rem]"
      >
        <Loaded
          query={popular}
          isEmpty={(report) => report.films.every((row) => row.tickets === 0)}
          empty={t('dashboard.noSales')}
        >
          {(report) => (
            <BarList
              label={t('dashboard.topFilms')}
              labelClass="w-[clamp(7rem,40%,12.5rem)]"
              valueClass="w-14"
              bars={report.films.slice(0, TOP_FILMS).map((row) => ({
                key: row.film.id,
                label: row.film.title,
                value: row.tickets,
                display: formatNumber(row.tickets, lang),
              }))}
            />
          )}
        </Loaded>
      </Panel>
      <Panel
        title={t('dashboard.formats')}
        note={t('dashboard.formatsNote')}
        className="flex-[1_1_26rem]"
      >
        <Loaded
          query={popular}
          isEmpty={(report) => report.formats.every((row) => row.tickets === 0)}
          empty={t('dashboard.noSales')}
        >
          {(report) => {
            const total = report.formats.reduce((sum, row) => sum + row.tickets, 0);
            return (
              <BarList
                label={t('dashboard.formats')}
                shares
                labelClass="w-14 font-semibold"
                valueClass="w-30"
                bars={report.formats.map((row) => ({
                  key: row.format,
                  label: row.format,
                  value: row.tickets / total,
                  display: `${formatPercent(row.tickets / total, lang)} · ${formatNumber(row.tickets, lang)}`,
                }))}
              />
            );
          }}
        </Loaded>
      </Panel>
    </div>
  );
}

import { tunisToday, type FilmFormat, type Locale } from '@smart-cinema/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { useLocale } from '../../../app/language';
import { formatNumber, formatPrice } from '../../../lib/format';
import { QueryError } from '../../browse/QueryError';
import { StatCard } from '../charts/StatCard';
import { formatPercent } from '../format';
import { useAdminT } from '../i18n';
import { useAdminScope } from '../scope';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import { Panel } from '../shell/Panel';
import { ExportMenu } from './ExportMenu';
import { FeedbackTable } from './FeedbackTable';
import { OccupancyGroups, OccupancyTable, type OccupancyGroup } from './OccupancyTable';
import { periodError, quickRange, type Period } from './period';
import {
  feedbackReportQuery,
  occupancyReportQuery,
  popularReportQuery,
  revenueReportQuery,
  type ReportFilter,
} from './queries';
import { ReportFilters } from './ReportFilters';
import { RevenuePerCinema, RevenuePerFilm } from './RevenueTables';
import { COMPLAINTS_HIGHLIGHTED } from './rules';

/**
 * Reports (docs/01 §5.11, RP-01 to RP-05): totals for the period, revenue per cinema and per film,
 * occupancy, and screening feedback per screen, filtered by period, cinema and film, each one also
 * a CSV file. The period and the film live in the address, so a report can be bookmarked.
 */
export function ReportsPage() {
  const { t } = useAdminT();
  const lang = useLocale();
  const { cinemaId } = useAdminScope();
  const [params, setParams] = useSearchParams();
  const today = tunisToday();

  const asked = { from: params.get('from') ?? '', to: params.get('to') ?? '' };
  const period: Period = periodError(asked) ? quickRange('thisMonth', today) : asked;
  const filmId = params.get('film') ?? undefined;
  const filter: ReportFilter = { ...period, cinemaId, filmId };

  const update = (changes: Record<string, string | undefined>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        return next;
      },
      { replace: true },
    );
  };

  const keep = { placeholderData: keepPreviousData } as const;
  const revenue = useQuery({ ...revenueReportQuery(lang, filter), ...keep });
  const occupancy = useQuery({ ...occupancyReportQuery(lang, filter), ...keep });
  const popular = useQuery({ ...popularReportQuery(lang, filter), ...keep });
  const feedback = useQuery({ ...feedbackReportQuery(lang, filter), ...keep });

  const [chosenGroup, setGroup] = useState<OccupancyGroup>('cinema');
  const oneCinema = cinemaId !== undefined;
  const group = oneCinema && chosenGroup === 'cinema' ? 'film' : chosenGroup;

  return (
    <AdminPage
      title={t('nav.reports')}
      lead={t('reports.lead')}
      actions={<ExportMenu filter={filter} />}
    >
      <ReportFilters
        period={period}
        today={today}
        onPeriod={(next) => {
          update({ from: next.from, to: next.to });
        }}
        filmId={filmId}
        onFilm={(film) => {
          update({ film });
        }}
      />

      <section aria-label={t('reports.totals')}>
        {revenue.isError ? (
          <QueryError onRetry={() => void revenue.refetch()} />
        ) : (
          <dl className="flex flex-wrap gap-4">
            <StatCard
              size="md"
              label={t('reports.total.revenue')}
              loading={!revenue.data}
              value={revenue.data && formatNumber(revenue.data.totalTnd, lang)}
              unit={t('unit.tnd')}
            />
            <StatCard
              size="md"
              label={t('reports.total.tickets')}
              loading={!revenue.data}
              value={revenue.data && formatNumber(revenue.data.tickets, lang)}
              trend="none"
              comparison={popular.data && formatsLine(popular.data.formats, lang)}
            />
            <StatCard
              size="md"
              label={t('reports.total.occupancy')}
              loading={!occupancy.data}
              value={
                occupancy.data &&
                (occupancy.data.average === null
                  ? t('dashboard.noData')
                  : formatPercent(occupancy.data.average, lang))
              }
            />
            <StatCard
              size="md"
              label={t('reports.total.refunded')}
              loading={!revenue.data}
              value={revenue.data && formatNumber(revenue.data.refunded.bookings, lang)}
              unit={
                revenue.data &&
                t('reports.refundedDetail', {
                  count: revenue.data.refunded.bookings,
                  amount: formatPrice(revenue.data.refunded.totalTnd, lang),
                })
              }
            />
          </dl>
        )}
      </section>

      <div className="flex flex-wrap items-start gap-6">
        {!oneCinema && (
          <Panel title={t('reports.perCinema')} flush className="flex-[1_1_28rem]">
            <Loaded
              flush
              query={revenue}
              isEmpty={(r) => r.tickets === 0}
              empty={t('reports.empty.revenue')}
            >
              {(report) => <RevenuePerCinema report={report} />}
            </Loaded>
          </Panel>
        )}
        <Panel title={t('reports.perFilm')} flush className="flex-[1_1_28rem]">
          <Loaded
            flush
            query={revenue}
            isEmpty={(r) => r.tickets === 0}
            empty={t('reports.empty.revenue')}
          >
            {(report) => <RevenuePerFilm report={report} />}
          </Loaded>
        </Panel>
      </div>

      <Panel
        title={t('reports.occupancy')}
        note={t('reports.occupancyNote')}
        action={<OccupancyGroups value={group} onChange={setGroup} oneCinema={oneCinema} />}
        flush
      >
        <Loaded
          flush
          query={occupancy}
          isEmpty={(r) => r.showtimes === 0}
          empty={t('reports.empty.occupancy')}
        >
          {(report) => <OccupancyTable report={report} group={group} />}
        </Loaded>
      </Panel>

      <Panel
        title={t('reports.feedback')}
        note={t('reports.feedbackNote', { n: COMPLAINTS_HIGHLIGHTED })}
        flush
      >
        <Loaded
          flush
          query={feedback}
          isEmpty={(r) => r.reviews === 0}
          empty={t('reports.empty.feedback')}
        >
          {(report) => <FeedbackTable report={report} />}
        </Loaded>
      </Panel>
    </AdminPage>
  );
}

/** "2D 52% · 3D 24% · IMAX 15% · 4DX 9%": RP-03's formats, for the tickets total. */
function formatsLine(
  formats: readonly { format: FilmFormat; tickets: number }[],
  lang: Locale,
): string | undefined {
  const total = formats.reduce((sum, row) => sum + row.tickets, 0);
  if (total === 0) return undefined;
  return formats
    .map((row) => `${row.format} ${formatPercent(row.tickets / total, lang)}`)
    .join(' · ');
}

import { addDays, tunisToday } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { useLocale } from '../../../app/language';
import { buttonClass } from '../../../components/buttonClass';
import { Icon } from '../../../components/Icon';
import { formatDay, formatNumber } from '../../../lib/format';
import { QueryError } from '../../browse/QueryError';
import { StatCard } from '../charts/StatCard';
import { formatLongDate, formatPercent, formatScore } from '../format';
import { useAdminT } from '../i18n';
import { feedbackReportQuery, occupancyReportQuery, revenueReportQuery } from '../reports/queries';
import { useAdminScope } from '../scope';
import { useScopeName } from '../scopeName';
import { AdminPage } from '../shell/AdminPage';
import { dayFigures, percentChange, pointChange, scoreChange, type Change } from './figures';
import { LatestFeedback } from './LatestFeedback';
import { RevenueCharts, TicketCharts } from './SalesCharts';
import { TonightTable } from './TonightTable';

/**
 * The dashboard (docs/06 §9, the approved D3 screen): today's key figures against the same day last
 * week, revenue by cinema and per day, top films and formats over the last 7 days, tonight's next
 * showtimes and the latest screening feedback, for the cinema chosen in the top bar.
 */
export function DashboardPage() {
  const { t } = useAdminT();
  const lang = useLocale();
  const today = tunisToday();
  const scope = useScopeName();
  return (
    <AdminPage
      title={t('nav.dashboard')}
      lead={t('dashboard.lead', { scope, date: formatLongDate(today, lang) })}
      actions={
        <Link to="reports" className={buttonClass({ variant: 'secondary' })}>
          {t('dashboard.openReports')}
          <Icon name="arrow-end" size={18} />
        </Link>
      }
    >
      <KeyFigures today={today} />
      <RevenueCharts today={today} />
      <TicketCharts today={today} />
      <div className="flex flex-wrap items-start gap-6">
        <TonightTable today={today} />
        <LatestFeedback />
      </div>
    </AdminPage>
  );
}

function KeyFigures({ today }: { today: string }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const { cinemaId } = useAdminScope();
  const weekAgo = addDays(today, -7);
  const queries = [
    useQuery(revenueReportQuery(lang, { from: addDays(today, -13), to: today, cinemaId })),
    useQuery(occupancyReportQuery(lang, { from: today, to: today, cinemaId })),
    useQuery(occupancyReportQuery(lang, { from: weekAgo, to: weekAgo, cinemaId })),
    useQuery(feedbackReportQuery(lang, { from: addDays(today, -6), to: today, cinemaId })),
    useQuery(feedbackReportQuery(lang, { from: addDays(today, -13), to: weekAgo, cinemaId })),
  ] as const;
  const [revenue, occupancy, occupancyBefore, feedback, feedbackBefore] = queries;

  if (queries.some((query) => query.isError)) {
    return (
      <QueryError
        onRetry={() => {
          for (const query of queries) if (query.isError) void query.refetch();
        }}
      />
    );
  }

  const days = revenue.data && dayFigures(revenue.data, today);
  const day = formatDay(weekAgo, lang);
  const number = (n: number) => formatNumber(n, lang);
  const vsDay = (c: Change, value: string) => compare(t, 'vsDay', c, value, day);
  const vsWeek = (c: Change, value: string) => compare(t, 'vsWeek', c, value);
  const percent = (c: Change) => t('delta.percent', { value: formatPercent(c.amount / 100, lang) });

  const revenueToday = days && percentChange(days.today.revenueTnd, days.weekAgo.revenueTnd);
  const revenueWeek = days && percentChange(days.last7, days.previous7);
  const ticketsToday = days && percentChange(days.today.tickets, days.weekAgo.tickets);
  const occupancyAverage = occupancy.data?.average ?? null;
  const occupancyChange =
    occupancy.data && occupancyBefore.data
      ? pointChange(occupancyAverage, occupancyBefore.data.average)
      : undefined;
  const score = feedback.data?.average ?? null;
  const scoreDiff =
    feedback.data && feedbackBefore.data
      ? scoreChange(score, feedbackBefore.data.average)
      : undefined;

  return (
    <section aria-label={t('dashboard.keyFigures')}>
      <dl className="flex flex-wrap gap-4">
        <StatCard
          label={t('dashboard.revenueToday')}
          loading={!days}
          value={days && number(days.today.revenueTnd)}
          unit={t('unit.tnd')}
          trend={revenueToday?.trend}
          comparison={revenueToday && vsDay(revenueToday, percent(revenueToday))}
        />
        <StatCard
          label={t('dashboard.revenueWeek')}
          loading={!days}
          value={days && number(days.last7)}
          unit={t('unit.tnd')}
          trend={revenueWeek?.trend}
          comparison={revenueWeek && vsWeek(revenueWeek, percent(revenueWeek))}
        />
        <StatCard
          label={t('dashboard.ticketsToday')}
          loading={!days}
          value={days && number(days.today.tickets)}
          trend={ticketsToday?.trend}
          comparison={ticketsToday && vsDay(ticketsToday, percent(ticketsToday))}
        />
        <StatCard
          label={t('dashboard.occupancyToday')}
          loading={!occupancy.data}
          value={
            occupancyAverage === null
              ? t('dashboard.noData')
              : formatPercent(occupancyAverage, lang)
          }
          trend={occupancyChange?.trend}
          comparison={
            occupancyChange && occupancyAverage !== null
              ? vsDay(occupancyChange, t('delta.points', { count: occupancyChange.amount }))
              : undefined
          }
        />
        <StatCard
          label={t('dashboard.feedbackScore')}
          loading={!feedback.data}
          value={score === null ? t('dashboard.noData') : formatScore(score, lang)}
          unit={score === null ? undefined : t('dashboard.outOf5')}
          trend={scoreDiff?.trend}
          comparison={
            scoreDiff && score !== null
              ? vsWeek(
                  scoreDiff,
                  t('delta.amount', { value: formatNumber(scoreDiff.amount, lang) }),
                )
              : undefined
          }
        />
      </dl>
    </section>
  );
}

/** "71% more than Wed 23 Dec", "About the same as the 7 days before", "Nothing to compare with…". */
function compare(
  t: ReturnType<typeof useAdminT>['t'],
  against: 'vsDay' | 'vsWeek',
  c: Change,
  value: string,
  day?: string,
): string {
  const kind = { up: 'more', down: 'less', same: 'same', none: 'none' }[c.trend];
  return t(`delta.${against}.${kind}`, { value, day });
}

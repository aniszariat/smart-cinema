import {
  getFeedbackReport,
  getFeedbackReportCsv,
  getOccupancyReport,
  getOccupancyReportCsv,
  getPopularReport,
  getPopularReportCsv,
  getRevenueReport,
  getRevenueReportCsv,
  type Locale,
} from '@smart-cinema/shared';
import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '../../../lib/api';
import { adminKey } from '../queries';
import type { Period } from './period';

/** What a report covers: its days, and optionally one cinema and one film (RP-05). */
export interface ReportFilter extends Period {
  cinemaId?: string | undefined;
  filmId?: string | undefined;
}

function reportQuery(filter: ReportFilter) {
  return {
    from: filter.from,
    to: filter.to,
    ...(filter.cinemaId ? { cinemaId: filter.cinemaId } : {}),
    ...(filter.filmId ? { filmId: filter.filmId } : {}),
  };
}

const key = (report: string, language: Locale, filter: ReportFilter) =>
  adminKey('reports', report, language, reportQuery(filter));

// Reports change only as people book, so a minute's reuse between pages is fine.
const STALE = 60_000;

export const revenueReportQuery = (language: Locale, filter: ReportFilter) =>
  queryOptions({
    queryKey: key('revenue', language, filter),
    queryFn: ({ signal }) =>
      apiRequest(getRevenueReport, { query: reportQuery(filter), language, signal }),
    staleTime: STALE,
  });

export const occupancyReportQuery = (language: Locale, filter: ReportFilter) =>
  queryOptions({
    queryKey: key('occupancy', language, filter),
    queryFn: ({ signal }) =>
      apiRequest(getOccupancyReport, { query: reportQuery(filter), language, signal }),
    staleTime: STALE,
  });

export const popularReportQuery = (language: Locale, filter: ReportFilter) =>
  queryOptions({
    queryKey: key('popular', language, filter),
    queryFn: ({ signal }) =>
      apiRequest(getPopularReport, { query: reportQuery(filter), language, signal }),
    staleTime: STALE,
  });

export const feedbackReportQuery = (language: Locale, filter: ReportFilter) =>
  queryOptions({
    queryKey: key('feedback', language, filter),
    queryFn: ({ signal }) =>
      apiRequest(getFeedbackReport, { query: reportQuery(filter), language, signal }),
    staleTime: STALE,
  });

export const CSV_REPORTS = ['revenue', 'occupancy', 'popular', 'feedback'] as const;
export type CsvReport = (typeof CSV_REPORTS)[number];

const CSV_ENDPOINTS = {
  revenue: getRevenueReportCsv,
  occupancy: getOccupancyReportCsv,
  popular: getPopularReportCsv,
  feedback: getFeedbackReportCsv,
} as const;

/** Fetches a report as CSV and saves it as `revenue-2026-12-01-2026-12-30.csv`. */
export async function downloadReport(report: CsvReport, filter: ReportFilter, language: Locale) {
  const csv = await apiRequest(CSV_ENDPOINTS[report], {
    query: { ...reportQuery(filter), format: 'csv' },
    language,
  });
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${report}-${filter.from}-${filter.to}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before letting go of the file.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

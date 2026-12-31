/**
 * The reports of the back office (docs/01 §5.11), worked out from the showtimes of the period and
 * their seats: people booked ÷ capacity for occupancy, booked seats × the price list for revenue
 * (refunded bookings drop out because their seats are free again), and the customers' screening
 * feedback. The CSV exports hold the same figures, one row per line of the report.
 */
import {
  feedbackReasonSchema,
  type FeedbackReason,
  type FeedbackReport,
  type FilmFormat,
  type NamedRef,
  type OccupancyReport,
  type OccupancyRow,
  type OccupancyShowtime,
  type PopularReport,
  type RevenueReport,
} from '@smart-cinema/shared';

import { FORMAT_ORDER } from '../catalogue';

/** One showtime of the period, with its sales so far. */
export interface ReportLine {
  showtimeId: string;
  date: string;
  startsAt: string;
  film: { id: string; title: string };
  cinema: NamedRef;
  screen: NamedRef;
  format: FilmFormat;
  booked: number;
  capacity: number;
  revenueTnd: number;
  bookings: number;
}

/** One piece of screening feedback of the period. */
export interface ReportFeedback {
  cinema: NamedRef;
  screen: NamedRef;
  score: number;
  reasons: readonly FeedbackReason[];
}

const FEEDBACK_REASONS = feedbackReasonSchema.options;

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

function group<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    const list = groups.get(id);
    if (list) list.push(item);
    else groups.set(id, [item]);
  }
  return groups;
}

const sum = <T>(items: readonly T[], value: (item: T) => number) =>
  items.reduce((total, item) => total + value(item), 0);

const round2 = (value: number) => Math.round(value * 100) / 100;

export function revenueReport(
  lines: readonly ReportLine[],
  refunded: { bookings: number; totalTnd: number },
): RevenueReport {
  const byCinema = [...group(lines, (line) => line.cinema.id).values()].map((list) => ({
    cinema: list[0]?.cinema ?? { id: '', name: '' },
    tickets: sum(list, (line) => line.booked),
    revenueTnd: sum(list, (line) => line.revenueTnd),
  }));
  const byFilm = [...group(lines, (line) => line.film.id).values()].map((list) => ({
    film: list[0]?.film ?? { id: '', title: '' },
    tickets: sum(list, (line) => line.booked),
    revenueTnd: sum(list, (line) => line.revenueTnd),
  }));
  const byDay = [...group(lines, (line) => line.date).entries()]
    .map(([date, list]) => ({
      date,
      tickets: sum(list, (line) => line.booked),
      revenueTnd: sum(list, (line) => line.revenueTnd),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    totalTnd: sum(lines, (line) => line.revenueTnd),
    tickets: sum(lines, (line) => line.booked),
    bookings: sum(lines, (line) => line.bookings),
    refunded,
    byCinema: byCinema.sort((a, b) => b.revenueTnd - a.revenueTnd || byName(a.cinema, b.cinema)),
    byFilm: byFilm.sort(
      (a, b) => b.revenueTnd - a.revenueTnd || a.film.title.localeCompare(b.film.title),
    ),
    byDay,
  };
}

function occupancyShowtime(line: ReportLine): OccupancyShowtime {
  return {
    showtimeId: line.showtimeId,
    film: line.film,
    cinema: line.cinema,
    screen: line.screen,
    format: line.format,
    startsAt: line.startsAt,
    booked: line.booked,
    capacity: line.capacity,
  };
}

const share = (line: ReportLine) => Math.min(1, line.booked / line.capacity);

function occupancyRows(
  lines: readonly ReportLine[],
  key: (line: ReportLine) => string,
  name: (line: ReportLine) => string,
): OccupancyRow[] {
  return [...group(lines, key).entries()]
    .map(([id, list]) => {
      const fullest = [...list].sort((a, b) => share(b) - share(a))[0];
      if (!fullest) throw new Error('Empty group');
      return {
        id,
        name: name(fullest),
        showtimes: list.length,
        average: round2(sum(list, share) / list.length),
        fullest: occupancyShowtime(fullest),
      };
    })
    .sort((a, b) => b.average - a.average || a.name.localeCompare(b.name));
}

export function occupancyReport(lines: readonly ReportLine[]): OccupancyReport {
  return {
    showtimes: lines.length,
    average: lines.length ? round2(sum(lines, share) / lines.length) : null,
    byCinema: occupancyRows(
      lines,
      (line) => line.cinema.id,
      (line) => line.cinema.name,
    ),
    byFilm: occupancyRows(
      lines,
      (line) => line.film.id,
      (line) => line.film.title,
    ),
    byScreen: occupancyRows(
      lines,
      (line) => line.screen.id,
      (line) => `${line.cinema.name} · ${line.screen.name}`,
    ),
    topShowtimes: [...lines]
      .sort((a, b) => share(b) - share(a) || a.startsAt.localeCompare(b.startsAt))
      .slice(0, 20)
      .map(occupancyShowtime),
  };
}

export function popularReport(lines: readonly ReportLine[]): PopularReport {
  const films = [...group(lines, (line) => line.film.id).values()]
    .map((list) => ({
      film: list[0]?.film ?? { id: '', title: '' },
      tickets: sum(list, (line) => line.booked),
    }))
    .sort((a, b) => b.tickets - a.tickets || a.film.title.localeCompare(b.film.title));
  const formats = FORMAT_ORDER.map((format) => ({
    format,
    tickets: sum(
      lines.filter((line) => line.format === format),
      (line) => line.booked,
    ),
  })).filter((entry) => lines.some((line) => line.format === entry.format));
  return { films, formats: formats.sort((a, b) => b.tickets - a.tickets) };
}

export function feedbackReport(items: readonly ReportFeedback[]): FeedbackReport {
  const byScreen = [...group(items, (item) => item.screen.id).values()].map((list) => {
    const first = list[0];
    if (!first) throw new Error('Empty group');
    const reasons = Object.fromEntries(
      FEEDBACK_REASONS.map((reason) => [
        reason,
        list.filter((item) => item.reasons.includes(reason)).length,
      ]),
    ) as Record<FeedbackReason, number>;
    return {
      cinema: first.cinema,
      screen: first.screen,
      reviews: list.length,
      average: round2(sum(list, (item) => item.score) / list.length),
      reasons,
    };
  });
  return {
    reviews: items.length,
    average: items.length ? round2(sum(items, (item) => item.score) / items.length) : null,
    byScreen: byScreen.sort(
      (a, b) =>
        a.average - b.average ||
        byName(a.cinema, b.cinema) ||
        a.screen.name.localeCompare(b.screen.name, undefined, { numeric: true }),
    ),
  };
}

/* ---------- CSV ---------- */

function cell(value: string | number): string {
  const text = String(value);
  // Quote anything with a separator, a quote or a line break; a leading = + - @ could run as a
  // formula in a spreadsheet, so it gets a quote mark in front.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function csv(rows: readonly (readonly (string | number)[])[]): string {
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function revenueCsv(lines: readonly ReportLine[]): string {
  const rows = [...group(lines, (l) => `${l.date}|${l.cinema.id}|${l.film.id}`).values()]
    .map((list) => {
      const first = list[0];
      if (!first) throw new Error('Empty group');
      return [
        first.date,
        first.cinema.name,
        first.film.title,
        sum(list, (line) => line.booked),
        sum(list, (line) => line.revenueTnd),
      ] as const;
    })
    .sort(
      (a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]) || a[2].localeCompare(b[2]),
    );
  return csv([['date', 'cinema', 'film', 'tickets', 'revenue_tnd'], ...rows]);
}

export function occupancyCsv(lines: readonly ReportLine[]): string {
  return csv([
    ['starts_at', 'cinema', 'screen', 'film', 'format', 'booked', 'capacity', 'occupancy'],
    ...[...lines]
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map((line) => [
        line.startsAt,
        line.cinema.name,
        line.screen.name,
        line.film.title,
        line.format,
        line.booked,
        line.capacity,
        round2(share(line)),
      ]),
  ]);
}

export function popularCsv(report: PopularReport): string {
  return csv([
    ['kind', 'name', 'tickets'],
    ...report.films.map((entry) => ['film', entry.film.title, entry.tickets]),
    ...report.formats.map((entry) => ['format', entry.format, entry.tickets]),
  ]);
}

export function feedbackCsv(report: FeedbackReport): string {
  return csv([
    ['cinema', 'screen', 'reviews', 'average', ...FEEDBACK_REASONS],
    ...report.byScreen.map((row) => [
      row.cinema.name,
      row.screen.name,
      row.reviews,
      row.average,
      ...FEEDBACK_REASONS.map((reason) => row.reasons[reason]),
    ]),
  ]);
}

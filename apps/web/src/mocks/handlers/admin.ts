/**
 * Back office and door check-in (docs/02 §6): cinemas, screens, seat layouts, prices, films and the
 * TMDB import, showtimes, bookings, feedback, staff, reports and the audit log, then the scanner.
 * Requests are validated with the contract's schemas and answers are checked against it; roles
 * and cinema scope are applied by the mock server (`server.admin`).
 *
 * The CSV exports share their report's path and answer when `format=csv` is asked for.
 */
import {
  cancelAdminBooking,
  cancelShowtime,
  checkInBooking,
  createCinema,
  createFilm,
  createScreen,
  createShowtime,
  createShowtimesBulk,
  getAdminBooking,
  getAdminBookings,
  getAdminCinema,
  getAdminCinemas,
  getAdminFeedback,
  getAdminFilm,
  getAdminFilms,
  getAdminShowtime,
  getAuditLog,
  getCinemaPrices,
  getFeedbackReport,
  getFeedbackReportCsv,
  getOccupancyReport,
  getOccupancyReportCsv,
  getPlanner,
  getPopularReport,
  getPopularReportCsv,
  getRevenueReport,
  getRevenueReportCsv,
  getScreenLayout,
  getStaff,
  importTmdbFilm,
  inviteStaff,
  lookupBooking,
  resendInvitation,
  saveScreenLayout,
  scanTicket,
  searchTmdb,
  setBlockedSeats,
  updateAdminFeedback,
  updateCinema,
  updateCinemaPrices,
  updateFilm,
  updateScreen,
  updateStaff,
  type EndpointDefinition,
} from '@smart-cinema/shared';
import { http, HttpResponse, type HttpHandler } from 'msw';
import type { z } from 'zod';

import { mockPath, respond } from '../contract';
import type { ReportQueryValue } from '../server/admin/AdminMock';
import type { StoredUser } from '../server/accounts';
import type { MockServer } from '../server/MockServer';
import { body, localeOf, param, query, run } from './requests';

type Locale = ReturnType<typeof localeOf>;

/** A report: JSON, or with `format=csv` the same figures as a file. */
function report<J extends EndpointDefinition & { query: z.ZodType }>(
  json: J,
  csv: EndpointDefinition & { query: z.ZodType; response: z.ZodString },
  staff: (request: Request) => StoredUser,
  data: (user: StoredUser, query: ReportQueryValue, locale: Locale) => z.input<J['response']>,
  file: (user: StoredUser, query: ReportQueryValue, locale: Locale) => string,
  name: string,
): HttpHandler {
  return http.get(mockPath(json), ({ request }) =>
    run(() => {
      const user = staff(request);
      const locale = localeOf(request);
      if (new URL(request.url).searchParams.get('format') === 'csv') {
        const values = query(csv, request) as ReportQueryValue;
        const text = csv.response.parse(file(user, values, locale));
        return new HttpResponse(text, {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="${name}-${values.from}-${values.to}.csv"`,
          },
        });
      }
      const values = query(json, request) as ReportQueryValue;
      return respond(json, data(user, values, locale) as never);
    }),
  );
}

export function createAdminHandlers(server: MockServer): HttpHandler[] {
  const staff = (request: Request) => server.staff(request.headers.get('Authorization'));
  const admin = server.admin;

  return [
    /* ---------- Cinemas, screens, layouts and prices ---------- */
    http.get(mockPath(getAdminCinemas), ({ request }) =>
      run(() => respond(getAdminCinemas, admin.cinemas(staff(request), localeOf(request)))),
    ),
    http.post(mockPath(createCinema), ({ request }) =>
      run(async () => {
        const user = staff(request);
        const input = await body(createCinema, request);
        return respond(createCinema, admin.createCinema(user, input, localeOf(request)), {
          status: 201,
        });
      }),
    ),
    http.get(mockPath(getAdminCinema), ({ request, params }) =>
      run(() =>
        respond(
          getAdminCinema,
          admin.cinema(staff(request), param(params, 'id'), localeOf(request)),
        ),
      ),
    ),
    http.put(mockPath(updateCinema), ({ request, params }) =>
      run(async () => {
        const user = staff(request);
        const input = await body(updateCinema, request);
        return respond(
          updateCinema,
          admin.updateCinema(user, param(params, 'id'), input, localeOf(request)),
        );
      }),
    ),
    http.post(mockPath(createScreen), ({ request, params }) =>
      run(async () => {
        const user = staff(request);
        const input = await body(createScreen, request);
        return respond(createScreen, admin.createScreen(user, param(params, 'id'), input), {
          status: 201,
        });
      }),
    ),
    http.put(mockPath(updateScreen), ({ request, params }) =>
      run(async () => {
        const user = staff(request);
        const input = await body(updateScreen, request);
        return respond(
          updateScreen,
          admin.updateScreen(user, param(params, 'id'), param(params, 'screenId'), input),
        );
      }),
    ),
    http.get(mockPath(getScreenLayout), ({ request, params }) =>
      run(() => respond(getScreenLayout, admin.layout(staff(request), param(params, 'id')))),
    ),
    http.put(mockPath(saveScreenLayout), ({ request, params }) =>
      run(async () => {
        const user = staff(request);
        const layout = await body(saveScreenLayout, request);
        return respond(saveScreenLayout, admin.saveLayout(user, param(params, 'id'), layout));
      }),
    ),
    http.get(mockPath(getCinemaPrices), ({ request, params }) =>
      run(() => respond(getCinemaPrices, admin.prices(staff(request), param(params, 'id')))),
    ),
    http.put(mockPath(updateCinemaPrices), ({ request, params }) =>
      run(async () => {
        const user = staff(request);
        const { prices } = await body(updateCinemaPrices, request);
        return respond(updateCinemaPrices, admin.updatePrices(user, param(params, 'id'), prices));
      }),
    ),

    /* ---------- Films and the TMDB import (before /films/:id) ---------- */
    http.get(mockPath(searchTmdb), ({ request }) =>
      run(() => {
        const user = staff(request);
        const { q } = query(searchTmdb, request);
        return respond(searchTmdb, admin.searchTmdb(user, q, localeOf(request)));
      }),
    ),
    http.post(mockPath(importTmdbFilm), ({ request }) =>
      run(async () => {
        const user = staff(request);
        const { tmdbId, ageRating } = await body(importTmdbFilm, request);
        return respond(importTmdbFilm, admin.importTmdb(user, tmdbId, ageRating), {
          status: 201,
        });
      }),
    ),
    http.get(mockPath(getAdminFilms), ({ request }) =>
      run(() => {
        const user = staff(request);
        return respond(
          getAdminFilms,
          admin.films(user, query(getAdminFilms, request), localeOf(request)),
        );
      }),
    ),
    http.post(mockPath(createFilm), ({ request }) =>
      run(async () => {
        const user = staff(request);
        const input = await body(createFilm, request);
        return respond(createFilm, admin.createFilm(user, input), { status: 201 });
      }),
    ),
    http.get(mockPath(getAdminFilm), ({ request, params }) =>
      run(() => respond(getAdminFilm, admin.film(staff(request), param(params, 'id')))),
    ),
    http.put(mockPath(updateFilm), ({ request, params }) =>
      run(async () => {
        const user = staff(request);
        const input = await body(updateFilm, request);
        return respond(updateFilm, admin.updateFilm(user, param(params, 'id'), input));
      }),
    ),

    /* ---------- Showtimes ---------- */
    http.get(mockPath(getPlanner), ({ request }) =>
      run(() => {
        const user = staff(request);
        const { date, cinemaId } = query(getPlanner, request);
        return respond(getPlanner, admin.planner(user, date, cinemaId, localeOf(request)));
      }),
    ),
    http.post(mockPath(createShowtimesBulk), ({ request }) =>
      run(async () => {
        const user = staff(request);
        const input = await body(createShowtimesBulk, request);
        return respond(
          createShowtimesBulk,
          { showtimes: admin.createShowtimes(user, input, localeOf(request)) },
          { status: 201 },
        );
      }),
    ),
    http.post(mockPath(createShowtime), ({ request }) =>
      run(async () => {
        const user = staff(request);
        const input = await body(createShowtime, request);
        return respond(createShowtime, admin.createShowtime(user, input, localeOf(request)), {
          status: 201,
        });
      }),
    ),
    http.get(mockPath(getAdminShowtime), ({ request, params }) =>
      run(() =>
        respond(
          getAdminShowtime,
          admin.showtime(staff(request), param(params, 'id'), localeOf(request)),
        ),
      ),
    ),
    http.post(mockPath(cancelShowtime), ({ request, params }) =>
      run(() =>
        respond(
          cancelShowtime,
          admin.cancelShowtime(staff(request), param(params, 'id'), localeOf(request)),
        ),
      ),
    ),
    http.put(mockPath(setBlockedSeats), ({ request, params }) =>
      run(async () => {
        const user = staff(request);
        const { seatIds } = await body(setBlockedSeats, request);
        return respond(
          setBlockedSeats,
          admin.setBlockedSeats(user, param(params, 'id'), seatIds, localeOf(request)),
        );
      }),
    ),

    /* ---------- Bookings and feedback ---------- */
    http.get(mockPath(getAdminBookings), ({ request }) =>
      run(() => {
        const user = staff(request);
        return respond(
          getAdminBookings,
          admin.bookings(user, query(getAdminBookings, request), localeOf(request)),
        );
      }),
    ),
    http.get(mockPath(getAdminBooking), ({ request, params }) =>
      run(() =>
        respond(
          getAdminBooking,
          admin.booking(staff(request), param(params, 'id'), localeOf(request)),
        ),
      ),
    ),
    http.post(mockPath(cancelAdminBooking), ({ request, params }) =>
      run(() =>
        respond(
          cancelAdminBooking,
          admin.cancelBooking(staff(request), param(params, 'id'), localeOf(request)),
        ),
      ),
    ),
    http.get(mockPath(getAdminFeedback), ({ request }) =>
      run(() => {
        const user = staff(request);
        return respond(
          getAdminFeedback,
          admin.feedback(user, query(getAdminFeedback, request), localeOf(request)),
        );
      }),
    ),
    http.patch(mockPath(updateAdminFeedback), ({ request, params }) =>
      run(async () => {
        const user = staff(request);
        const changes = await body(updateAdminFeedback, request);
        return respond(
          updateAdminFeedback,
          admin.updateFeedback(user, param(params, 'id'), changes, localeOf(request)),
        );
      }),
    ),

    /* ---------- Staff and audit log ---------- */
    http.get(mockPath(getStaff), ({ request }) =>
      run(() => {
        const user = staff(request);
        return respond(getStaff, admin.staffList(user, query(getStaff, request)));
      }),
    ),
    http.post(mockPath(inviteStaff), ({ request }) =>
      run(async () => {
        const user = staff(request);
        const input = await body(inviteStaff, request);
        return respond(inviteStaff, admin.invite(user, input), { status: 201 });
      }),
    ),
    http.patch(mockPath(updateStaff), ({ request, params }) =>
      run(async () => {
        const user = staff(request);
        const { disabled } = await body(updateStaff, request);
        return respond(updateStaff, admin.setDisabled(user, param(params, 'id'), disabled));
      }),
    ),
    http.post(mockPath(resendInvitation), ({ request, params }) =>
      run(() =>
        respond(resendInvitation, admin.resendInvitation(staff(request), param(params, 'id'))),
      ),
    ),
    http.get(mockPath(getAuditLog), ({ request }) =>
      run(() => {
        const user = staff(request);
        return respond(getAuditLog, admin.auditLog(user, query(getAuditLog, request)));
      }),
    ),

    /* ---------- Reports ---------- */
    report(
      getRevenueReport,
      getRevenueReportCsv,
      staff,
      (u, q, l) => admin.revenue(u, q, l),
      (u, q, l) => admin.revenueCsv(u, q, l),
      'revenue',
    ),
    report(
      getOccupancyReport,
      getOccupancyReportCsv,
      staff,
      (u, q, l) => admin.occupancy(u, q, l),
      (u, q, l) => admin.occupancyCsv(u, q, l),
      'occupancy',
    ),
    report(
      getPopularReport,
      getPopularReportCsv,
      staff,
      (u, q, l) => admin.popular(u, q, l),
      (u, q, l) => admin.popularCsv(u, q, l),
      'popular',
    ),
    report(
      getFeedbackReport,
      getFeedbackReportCsv,
      staff,
      (u, q, l) => admin.feedbackReport(u, q, l),
      (u, q, l) => admin.feedbackCsv(u, q, l),
      'feedback',
    ),

    /* ---------- Door check-in (docs/04 §11) ---------- */
    http.post(mockPath(scanTicket), ({ request }) =>
      run(async () => {
        const user = staff(request);
        const { code } = await body(scanTicket, request);
        return respond(scanTicket, admin.scan(user, code, localeOf(request)));
      }),
    ),
    http.get(mockPath(lookupBooking), ({ request }) =>
      run(() => {
        const user = staff(request);
        const { reference } = query(lookupBooking, request);
        return respond(lookupBooking, admin.lookup(user, reference, localeOf(request)));
      }),
    ),
    http.post(mockPath(checkInBooking), ({ request, params }) =>
      run(() =>
        respond(
          checkInBooking,
          admin.checkInById(staff(request), param(params, 'id'), localeOf(request)),
        ),
      ),
    ),
  ];
}

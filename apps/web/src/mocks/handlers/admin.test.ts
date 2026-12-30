import { DEMO_CUSTOMERS, DEMO_STAFF, DEMO_STAFF_PASSWORD } from '@smart-cinema/demo-data';
import {
  addDays,
  adminCinemaSchema,
  adminShowtimeDetailSchema,
  adminShowtimeSchema,
  apiErrorSchema,
  feedbackReportSchema,
  getAdminCinemas,
  getAdminFeedback,
  getAuditLog,
  getPlanner,
  getStaff,
  meSchema,
  revenueReportSchema,
  scanResultSchema,
  screenLayoutSchema,
  sessionSchema,
  showtimeOverlapDetailsSchema,
  staffMemberSchema,
  type ErrorCode,
  type LayoutSeat,
  type ScanResultKind,
} from '@smart-cinema/shared';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { SampleTicket } from '../server/admin/AdminMock';
import { MockServer, type KeyValueStore } from '../server/MockServer';
import { handlersFor } from './index';

const ORIGIN = window.location.origin;
const MINUTE = 60_000;
const http = setupServer();
/** Wednesday 30 December 2026, 19:00 in Tunis: evening shows open for check-in. */
const EVENING = Date.parse('2026-12-30T18:00:00Z');
let clock = EVENING;
let storage: KeyValueStore;
let mock: MockServer;

function memory(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

async function start(): Promise<void> {
  mock = new MockServer({ visitors: false, now: () => clock, storage });
  await mock.ready;
  http.resetHandlers(...handlersFor(['guest', 'customer', 'admin'], mock));
}

beforeAll(() => {
  http.listen({ onUnhandledFrame: 'error' });
});
beforeEach(async () => {
  clock = EVENING;
  storage = memory();
  await start();
});
afterAll(() => {
  http.close();
});

async function call(
  method: string,
  path: string,
  options: { token?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${ORIGIN}/api${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  const isJson = response.headers.get('Content-Type')?.includes('json') ?? false;
  return {
    status: response.status,
    json: isJson ? (JSON.parse(text) as unknown) : undefined,
    text,
    type: response.headers.get('Content-Type'),
  };
}

function errorCode(json: unknown): ErrorCode {
  return apiErrorSchema.parse(json).error.code;
}

function staffEmail(key: string): string {
  const member = DEMO_STAFF.find((s) => s.key === key);
  if (!member) throw new Error(`No demo staff ${key}`);
  return member.email;
}

async function signIn(email: string, password = DEMO_STAFF_PASSWORD): Promise<string> {
  const { status, json } = await call('POST', '/auth/login', { body: { email, password } });
  expect(status).toBe(200);
  return sessionSchema.parse(json).accessToken;
}

const cinemaId = (slug: string) => {
  const cinema = mock.catalogue.cinemaBySlug.get(slug);
  if (!cinema) throw new Error(`No cinema ${slug}`);
  return cinema.id;
};

describe('roles and cinema scope (docs/02 §5.3)', () => {
  it('tells the app who a staff member is and where they work', async () => {
    const token = await signIn(staffEmail('ines'));
    const me = meSchema.parse((await call('GET', '/me', { token })).json);
    expect(me.role).toBe('cinema_manager');
    expect(me.cinema).toEqual({ id: cinemaId('pathe-azur-city'), name: 'Pathé Azur City' });
  });

  it('keeps a manager inside their own cinema', async () => {
    const token = await signIn(staffEmail('ines'));
    const list = getAdminCinemas.response.parse(
      (await call('GET', '/admin/cinemas', { token })).json,
    );
    expect(list.cinemas.map((c) => c.slug)).toEqual(['pathe-azur-city']);

    const other = await call('GET', `/admin/cinemas/${cinemaId('pathe-tunis-city')}`, { token });
    expect(other.status).toBe(404);
    const planner = await call(
      'GET',
      `/admin/showtimes?date=2026-12-31&cinemaId=${cinemaId('pathe-tunis-city')}`,
      { token },
    );
    expect(planner.status).toBe(404);
    const audit = await call('GET', '/admin/audit-log', { token });
    expect(errorCode(audit.json)).toBe('FORBIDDEN');
    const create = await call('POST', '/admin/cinemas', {
      token,
      body: {
        name: 'Ciné Test',
        citySlug: 'tunis',
        address: 'Rue de Test',
        phone: '+216 00 000 009',
        latitude: 36.8,
        longitude: 10.18,
        preshowMinutes: 15,
        cleaningMinutes: 15,
        isActive: true,
      },
    });
    expect(create.status).toBe(403);
  });

  it('lets a super admin see every cinema and the audit log', async () => {
    const token = await signIn(staffEmail('sami'));
    const list = getAdminCinemas.response.parse(
      (await call('GET', '/admin/cinemas', { token })).json,
    );
    expect(list.cinemas).toHaveLength(6);
    const audit = getAuditLog.response.parse(
      (await call('GET', '/admin/audit-log', { token })).json,
    );
    expect(audit.items.map((e) => e.action)).toContain('staff.invited');
  });

  it('refuses customers and door staff in the back office', async () => {
    const customer = DEMO_CUSTOMERS[0];
    if (!customer) throw new Error('No demo customer');
    const customerToken = await signIn(customer.email);
    expect((await call('GET', '/admin/cinemas', { token: customerToken })).status).toBe(403);
    const doorToken = await signIn(staffEmail('walid'));
    expect((await call('GET', '/admin/cinemas', { token: doorToken })).status).toBe(403);
    // Staff don't book: the customer-only endpoints refuse them.
    expect((await call('GET', '/bookings', { token: doorToken })).status).toBe(403);
  });

  it('keeps invited and turned-off staff out', async () => {
    const turnedOff = await call('POST', '/auth/login', {
      body: { email: staffEmail('firas'), password: DEMO_STAFF_PASSWORD },
    });
    expect(turnedOff.status).toBe(401);
    const invited = await call('POST', '/auth/login', {
      body: { email: staffEmail('rim'), password: DEMO_STAFF_PASSWORD },
    });
    expect(invited.status).toBe(401);
  });
});

describe('showtime planner (BR-06, BR-07)', () => {
  async function plannerOf(token: string, date: string) {
    return getPlanner.response.parse(
      (await call('GET', `/admin/showtimes?date=${date}`, { token })).json,
    );
  }

  it('refuses an overlap and names the showtime in the way', async () => {
    const token = await signIn(staffEmail('ines'));
    const tomorrow = addDays(mock.catalogue.today, 1);
    const plan = await plannerOf(token, tomorrow);
    const busy = plan.showtimes[0];
    if (!busy) throw new Error('No showtimes tomorrow');
    const film = mock.catalogue.films.find((f) => f.id === busy.film.id);
    const answer = await call('POST', '/admin/showtimes', {
      token,
      body: {
        filmId: busy.film.id,
        screenId: busy.screen.id,
        format: busy.format,
        audioLanguage: 'en',
        subtitleLanguage: 'fr',
        startsAt: new Date(Date.parse(busy.startsAt) + 10 * MINUTE).toISOString(),
      },
    });
    expect(answer.status).toBe(409);
    const error = apiErrorSchema.parse(answer.json).error;
    expect(error.code).toBe('SHOWTIME_OVERLAP');
    const details = showtimeOverlapDetailsSchema.parse(error.details);
    expect(details.clashes.map((c) => c.showtimeId)).toContain(busy.id);
    expect(film).toBeDefined();
  });

  it('plans a showtime in a free slot, with its end and cleaning time', async () => {
    const token = await signIn(staffEmail('ines'));
    const tomorrow = addDays(mock.catalogue.today, 1);
    const plan = await plannerOf(token, tomorrow);
    const screen = plan.cinemas[0]?.screens.find((s) => s.formats.includes('2D'));
    const film = mock.catalogue.films.find((f) => f.demo.slug === 'inception-2010');
    if (!screen || !film) throw new Error('Missing demo data');
    // 08:00 in Tunis: the first shows start at 10:30.
    const startsAt = `${tomorrow}T07:00:00.000Z`;
    const answer = await call('POST', '/admin/showtimes', {
      token,
      body: {
        filmId: film.id,
        screenId: screen.id,
        format: '2D',
        audioLanguage: 'en',
        subtitleLanguage: 'fr',
        startsAt,
      },
    });
    expect(answer.status).toBe(201);
    const showtime = adminShowtimeSchema.parse(answer.json);
    const preshow = plan.cinemas[0]?.preshowMinutes ?? 0;
    const cleaning = plan.cinemas[0]?.cleaningMinutes ?? 0;
    expect(Date.parse(showtime.endsAt) - Date.parse(startsAt)).toBe(
      (preshow + film.demo.runtimeMinutes) * MINUTE,
    );
    expect(Date.parse(showtime.blockedUntil) - Date.parse(showtime.endsAt)).toBe(cleaning * MINUTE);
    expect(showtime.bookedPeople).toBe(0);
    // Customers see it, and it stays after a reload.
    const films = await call('GET', `/films/${film.demo.slug}/showtimes?date=${tomorrow}`);
    expect(JSON.stringify(films.json)).toContain(showtime.id);
    await start();
    expect(mock.catalogue.showtimeById.get(showtime.id)?.status).toBe('scheduled');
  });

  it('saves a repeat all or nothing', async () => {
    const token = await signIn(staffEmail('ines'));
    const tomorrow = addDays(mock.catalogue.today, 1);
    const plan = await plannerOf(token, tomorrow);
    const busy = plan.showtimes[0];
    if (!busy) throw new Error('No showtimes tomorrow');
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Tunis',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(busy.startsAt));
    const before = mock.catalogue.showtimes.length;
    const answer = await call('POST', '/admin/showtimes/bulk', {
      token,
      body: {
        filmId: busy.film.id,
        screenId: busy.screen.id,
        format: busy.format,
        audioLanguage: 'en',
        subtitleLanguage: 'fr',
        time,
        from: tomorrow,
        to: addDays(tomorrow, 6),
        weekdays: [0, 1, 2, 3, 4, 5, 6],
      },
    });
    expect(errorCode(answer.json)).toBe('SHOWTIME_OVERLAP');
    expect(mock.catalogue.showtimes.length).toBe(before);
  });

  it('cancels a showtime with its bookings and hides it from customers', async () => {
    const token = await signIn(staffEmail('sami'));
    const booking = mock.admin.sampleTicket('too_early')?.reference;
    const stored = mock.outbox().length;
    const saved = (await call('GET', `/admin/bookings?reference=${booking ?? ''}`, { token }))
      .json as { items: { showtimeId: string }[] };
    const showtimeId = saved.items[0]?.showtimeId;
    if (!showtimeId) throw new Error('No booking to cancel');
    const answer = await call('POST', `/admin/showtimes/${showtimeId}/cancel`, { token });
    expect(answer.status).toBe(200);
    const detail = adminShowtimeDetailSchema.parse(answer.json);
    expect(detail.status).toBe('cancelled');
    expect(detail.refundedBookings).toBeGreaterThan(0);
    expect(detail.bookedPeople).toBe(0);
    expect(mock.outbox().length).toBe(stored + 1);
    const again = await call('POST', `/admin/showtimes/${showtimeId}/cancel`, { token });
    expect(errorCode(again.json)).toBe('CANCELLATION_CLOSED');
    const seen = await call('GET', `/showtimes/${showtimeId}`);
    expect((seen.json as { salesOpen: boolean }).salesOpen).toBe(false);
  });

  it('blocks free seats only, until the show starts', async () => {
    const token = await signIn(staffEmail('ines'));
    const showtime = mock.catalogue.showtimes.find(
      (s) => s.cinema.demo.slug === 'pathe-azur-city' && s.dayOffset === 1,
    );
    if (!showtime) throw new Error('No showtime tomorrow');
    const detail = adminShowtimeDetailSchema.parse(
      (await call('GET', `/admin/showtimes/${showtime.id}`, { token })).json,
    );
    const free = detail.seatMap.seats.filter((s) => s.status === 'available').slice(0, 2);
    const booked = detail.seatMap.seats.find((s) => s.status === 'booked');
    if (!booked || free.length < 2) throw new Error('Unexpected seat map');
    const refused = await call('PUT', `/admin/showtimes/${showtime.id}/blocked-seats`, {
      token,
      body: { seatIds: [booked.id] },
    });
    expect(errorCode(refused.json)).toBe('SEAT_UNAVAILABLE');
    const done = adminShowtimeDetailSchema.parse(
      (
        await call('PUT', `/admin/showtimes/${showtime.id}/blocked-seats`, {
          token,
          body: { seatIds: free.map((s) => s.id) },
        })
      ).json,
    );
    expect(done.blockedSeats).toBe(2);
    await start();
    const seats = (await call('GET', `/showtimes/${showtime.id}/seats`)).json as {
      seats: { id: string; status: string }[];
    };
    const blocked = seats.seats.filter((s) => s.status === 'blocked').map((s) => s.id);
    expect(blocked.sort()).toEqual(free.map((s) => s.id).sort());
  });
});

describe('seat layouts (docs/03 §3)', () => {
  it('saves a new version and keeps the old one for its showtimes', async () => {
    const token = await signIn(staffEmail('ines'));
    const cinema = adminCinemaSchema.parse(
      (await call('GET', `/admin/cinemas/${cinemaId('pathe-azur-city')}`, { token })).json,
    );
    const screen = cinema.screens.find((s) => s.name === 'Salle 8');
    if (!screen) throw new Error('No Salle 8');
    const old = mock.catalogue.showtimes.find(
      (s) => s.screen.id === screen.id && s.dayOffset === 2,
    );
    const seats: LayoutSeat[] = ['A', 'B'].flatMap((row, gridRow) =>
      Array.from({ length: 6 }, (_, n) => ({
        row,
        number: n + 1,
        gridRow,
        gridCol: n,
        type: 'standard',
      })),
    );
    seats.push({ row: 'C', number: 1, gridRow: 2, gridCol: 1, type: 'couple' });
    const bad = await call('PUT', `/admin/screens/${screen.id}/layout`, {
      token,
      body: { rows: 3, columns: 6, seats: [...seats, { ...seats[0], gridCol: 5 }] },
    });
    expect(errorCode(bad.json)).toBe('VALIDATION_FAILED');
    const saved = screenLayoutSchema.parse(
      (
        await call('PUT', `/admin/screens/${screen.id}/layout`, {
          token,
          body: { rows: 3, columns: 6, seats },
        })
      ).json,
    );
    expect(saved.version).toBe(2);
    expect(saved.versions.map((v) => [v.version, v.capacity])).toEqual([
      [2, 14],
      [1, screen.capacity],
    ]);
    expect(old?.screen.layoutVersion).toBe(1);
    await start();
    const reloaded = screenLayoutSchema.parse(
      (
        await call('GET', `/admin/screens/${screen.id}/layout`, {
          token: await signIn(staffEmail('ines')),
        })
      ).json,
    );
    expect(reloaded.version).toBe(2);
    expect(reloaded.seats).toHaveLength(13);
  });
});

describe('staff invitations (AD-08)', () => {
  it('lets a manager invite door staff of their own cinema only', async () => {
    const token = await signIn(staffEmail('ines'));
    const invite = (role: string, cinema: string) =>
      call('POST', '/admin/users', {
        token,
        body: {
          firstName: 'Meriem',
          lastName: 'Khelifi',
          email: 'meriem.khelifi@smartcinema.example',
          role,
          cinemaId: cinemaId(cinema),
          language: 'fr',
        },
      });
    expect((await invite('cinema_manager', 'pathe-azur-city')).status).toBe(403);
    expect((await invite('door_staff', 'pathe-sousse')).status).toBe(404);
    const created = await invite('door_staff', 'pathe-azur-city');
    expect(created.status).toBe(201);
    const member = staffMemberSchema.parse(created.json);
    expect(member.status).toBe('invited');
    const link = mock.outbox().at(-1)?.link ?? '';
    expect(link).toMatch(/\/fr\/auth\/reset\?token=.+&invite=1$/);

    const team = getStaff.response.parse((await call('GET', '/admin/users', { token })).json);
    expect(
      team.users.every((u) => u.role === 'door_staff' && u.cinema.name === 'Pathé Azur City'),
    ).toBe(true);
    const expired = team.users.find((u) => u.lastName === 'Chaabane');
    expect(expired?.invitation?.expired).toBe(true);

    const accepted = team.users.find((u) => u.lastName === 'Mejri');
    const resend = await call('POST', `/admin/users/${accepted?.id ?? ''}/invite`, { token });
    expect(errorCode(resend.json)).toBe('INVITE_ACCEPTED');

    const token2 = new URL(link, ORIGIN).searchParams.get('token');
    const chosen = await call('POST', '/auth/reset-password', {
      body: { token: token2, password: 'a-new-password' },
    });
    expect(chosen.status).toBe(204);
    await signIn('meriem.khelifi@smartcinema.example', 'a-new-password');
  });
});

describe('door check-in (docs/04 §11)', () => {
  it('gives every scan result', async () => {
    const token = await signIn(staffEmail('walid'));
    const kinds: SampleTicket[] = [
      'valid',
      'already_used',
      'cancelled',
      'wrong_cinema',
      'too_early',
      'too_late',
      'unknown',
    ];
    const results: ScanResultKind[] = [];
    for (const kind of kinds) {
      const ticket = mock.admin.sampleTicket(kind);
      if (!ticket) throw new Error(`No sample ticket for ${kind}`);
      const answer = await call('POST', '/checkin/scan', { token, body: { code: ticket.code } });
      results.push(scanResultSchema.parse(answer.json).result);
    }
    expect(results).toEqual(kinds);
  });

  it('checks a ticket in once, also by reference', async () => {
    const token = await signIn(staffEmail('walid'));
    const ticket = mock.admin.sampleTicket('valid');
    if (!ticket) throw new Error('No sample ticket');
    const found = await call('GET', `/checkin/lookup?reference=${ticket.reference.toLowerCase()}`, {
      token,
    });
    const ready = found.json as { result: string; booking: { id: string } };
    expect(ready.result).toBe('ready');
    const first = scanResultSchema.parse(
      (await call('POST', `/checkin/bookings/${ready.booking.id}`, { token })).json,
    );
    expect(first.result).toBe('valid');
    const second = scanResultSchema.parse(
      (await call('POST', '/checkin/scan', { token, body: { code: ticket.code } })).json,
    );
    expect(second).toMatchObject({ result: 'already_used', checkedInBy: 'Walid Mejri' });
    const elsewhere = mock.admin.sampleTicket('valid', 'pathe-tunis-city');
    if (!elsewhere) throw new Error('No sample ticket elsewhere');
    const lookup = await call('GET', `/checkin/lookup?reference=${elsewhere.reference}`, { token });
    expect(lookup.status).toBe(404);
  });
});

describe('reports and feedback (docs/01 §5.11, AD-09)', () => {
  const lastWeeks = () => {
    const to = addDays(mock.catalogue.today, -1);
    return `from=${addDays(to, -27)}&to=${to}`;
  };

  it('adds up revenue for the cinemas in scope', async () => {
    const all = revenueReportSchema.parse(
      (
        await call('GET', `/admin/reports/revenue?${lastWeeks()}`, {
          token: await signIn(staffEmail('sami')),
        })
      ).json,
    );
    expect(all.byCinema).toHaveLength(6);
    expect(all.totalTnd).toBe(all.byCinema.reduce((sum, c) => sum + c.revenueTnd, 0));
    const own = revenueReportSchema.parse(
      (
        await call('GET', `/admin/reports/revenue?${lastWeeks()}`, {
          token: await signIn(staffEmail('ines')),
        })
      ).json,
    );
    expect(own.byCinema.map((c) => c.cinema.name)).toEqual(['Pathé Azur City']);
    expect(own.totalTnd).toBeLessThan(all.totalTnd);
  });

  it('exports a report as CSV', async () => {
    const token = await signIn(staffEmail('ines'));
    const answer = await call('GET', `/admin/reports/occupancy?${lastWeeks()}&format=csv`, {
      token,
    });
    expect(answer.type).toContain('text/csv');
    expect(answer.text.split('\r\n')[0]).toBe(
      'starts_at,cinema,screen,film,format,booked,capacity,occupancy',
    );
  });

  it('flags the screen with repeated sound complaints', async () => {
    const token = await signIn(staffEmail('ines'));
    const report = feedbackReportSchema.parse(
      (await call('GET', `/admin/reports/feedback?${lastWeeks()}`, { token })).json,
    );
    const salle3 = report.byScreen.find((row) => row.screen.name === 'Salle 3');
    expect(salle3?.reasons.sound).toBeGreaterThanOrEqual(8);
  });

  it('works the feedback inbox: status, note and counts', async () => {
    const token = await signIn(staffEmail('ines'));
    const inbox = getAdminFeedback.response.parse(
      (await call('GET', '/admin/feedback?status=new', { token })).json,
    );
    const item = inbox.items[0];
    if (!item) throw new Error('No new feedback');
    const updated = await call('PATCH', `/admin/feedback/${item.id}`, {
      token,
      body: { status: 'resolved', managerNote: 'Speakers checked.' },
    });
    expect(updated.json).toMatchObject({
      status: 'resolved',
      managerNote: 'Speakers checked.',
      handledBy: 'Ines Gharbi',
    });
    const after = getAdminFeedback.response.parse(
      (await call('GET', '/admin/feedback?status=new', { token })).json,
    );
    expect(after.counts.new).toBe(inbox.counts.new - 1);
    expect(after.counts.resolved).toBe(inbox.counts.resolved + 1);
  });
});

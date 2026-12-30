import {
  apiErrorSchema,
  createCheckout,
  getFilms,
  getHealth,
  validationDetailsSchema,
} from '@smart-cinema/shared';
import { http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { mockPath, respond, respondError } from '../contract';
import { MockServer } from '../server/MockServer';
import { handlersFor } from './index';

// jsdom's location is http://localhost:3000, which relative handler paths resolve against.
const ORIGIN = window.location.origin;
const server = setupServer();
const mock = new MockServer({ visitors: false });
const guest = () => handlersFor(['guest'], mock, { assistantDelayMs: [0, 0] });

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});

describe('mock handlers', () => {
  it('answers GET /api/health from the guest area, following the contract', async () => {
    server.use(...guest());
    const response = await fetch(`${ORIGIN}/api/health`);
    expect(response.status).toBe(200);
    expect(getHealth.response.safeParse(await response.json()).success).toBe(true);
  });

  it('leaves the requests of areas that are not mocked alone', () => {
    expect(handlersFor([], mock)).toEqual([]);
    expect(guest().length).toBeGreaterThan(0);
    expect(handlersFor(['customer'], mock).length).toBeGreaterThan(0);
    expect(handlersFor(['admin'], mock).length).toBeGreaterThan(0);
  });

  it('answers in the language of the Accept-Language header and reads repeated filters', async () => {
    server.use(...guest());
    const response = await fetch(`${ORIGIN}/api/films?genre=animation&genre=family&format=2D`, {
      headers: { 'Accept-Language': 'de-DE,de;q=0.9' },
    });
    expect(response.status).toBe(200);
    const { films } = getFilms.response.parse(await response.json());
    expect(films.length).toBeGreaterThan(0);
    const genres = films.flatMap((f) => f.genres.map((g) => g.name));
    expect(genres).toContain('Familie');
  });

  it('validates requests and lists every invalid field', async () => {
    server.use(...guest());
    const response = await fetch(`${ORIGIN}${mockPath(createCheckout)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ showtimeId: 'nope', seatIds: [] }),
    });
    expect(response.status).toBe(400);
    const body = apiErrorSchema.parse(await response.json());
    expect(body.error.code).toBe('VALIDATION_FAILED');
    const details = validationDetailsSchema.parse(body.error.details);
    expect(details.issues.map((i) => i.path).sort()).toEqual(['seatIds', 'showtimeId']);
  });

  it('answers NOT_FOUND for unknown films', async () => {
    server.use(...guest());
    const response = await fetch(`${ORIGIN}/api/films/no-such-film`);
    expect(response.status).toBe(404);
    expect(apiErrorSchema.parse(await response.json()).error.code).toBe('NOT_FOUND');
  });

  it('draws the demo films’ posters as SVG images', async () => {
    server.use(...guest());
    const response = await fetch(`${ORIGIN}/media/posters/inception-2010.svg`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/svg+xml');
    expect(await response.text()).toContain('Inception');
    expect((await fetch(`${ORIGIN}/media/posters/nope.svg`)).status).toBe(404);
  });
});

describe('contract helpers', () => {
  it('builds paths with the /api prefix', () => {
    expect(mockPath(getHealth)).toBe('/api/health');
  });

  it('refuses to answer with data that breaks the contract', () => {
    expect(() =>
      respond(getHealth, { status: 'down', time: 'later' } as unknown as Parameters<
        typeof respond<typeof getHealth>
      >[1]),
    ).toThrow();
  });

  it('answers errors with the status of their code', async () => {
    server.use(
      http.get(`${ORIGIN}/api/oops`, () =>
        respondError('SEAT_UNAVAILABLE', 'Taken', { seatIds: [] }),
      ),
    );
    const response = await fetch(`${ORIGIN}/api/oops`);
    expect(response.status).toBe(409);
    const body = apiErrorSchema.parse(await response.json());
    expect(body.error.code).toBe('SEAT_UNAVAILABLE');
  });
});

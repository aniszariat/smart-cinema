import { apiErrorSchema, getHealth } from '@smart-cinema/shared';
import { http } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { mockPath, respond, respondError } from '../contract';
import { handlersFor } from './index';

// jsdom's location is http://localhost:3000, which relative handler paths resolve against.
const ORIGIN = window.location.origin;
const server = setupServer();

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
    server.use(...handlersFor(['guest']));
    const response = await fetch(`${ORIGIN}/api/health`);
    expect(response.status).toBe(200);
    expect(getHealth.response.safeParse(await response.json()).success).toBe(true);
  });

  it('leaves the requests of areas that are not mocked alone', () => {
    expect(handlersFor([])).toEqual([]);
    expect(handlersFor(['customer', 'admin'])).toEqual([]);
    expect(handlersFor(['guest']).length).toBeGreaterThan(0);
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

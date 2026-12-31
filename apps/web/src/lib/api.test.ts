import {
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  defineEndpoint,
  errorBody,
  getBookingCalendar,
  getHealth,
} from '@smart-cinema/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ApiError, apiRequest } from './api';
import { getAccessToken, onSessionEnded, setAccessToken } from './session';

function respond(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockFetch(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const getFilm = defineEndpoint({
  method: 'GET',
  path: '/films/:slug',
  query: z.object({ locale: z.string().optional(), genres: z.array(z.string()).optional() }),
  response: z.object({ slug: z.string() }),
});

const createThing = defineEndpoint({
  method: 'POST',
  path: '/things',
  body: z.object({ name: z.string() }),
  response: z.object({ id: z.string() }),
});

afterEach(() => {
  vi.unstubAllGlobals();
  setAccessToken(null);
});

const ME = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'yasmine@example.com',
  firstName: 'Yasmine',
  lastName: 'Trabelsi',
  role: 'customer',
  cinema: null,
  language: 'fr',
  theme: 'dark',
  emailVerified: true,
  favouriteGenres: [],
  phone: null,
  paymentCodeChannel: 'email',
};

function headersOf(call: Parameters<typeof fetch> | undefined): Record<string, string> {
  return (call?.[1]?.headers ?? {}) as Record<string, string>;
}

describe('apiRequest', () => {
  it('calls the endpoint path and returns the validated response', async () => {
    const fetchMock = mockFetch(respond(200, { status: 'ok', time: '2026-12-28T10:00:00+01:00' }));
    const data = await apiRequest(getHealth);
    expect(data.status).toBe('ok');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('fills path parameters and the query string', async () => {
    const fetchMock = mockFetch(respond(200, { slug: 'inception-2010' }));
    await apiRequest(getFilm, {
      params: { slug: 'inception-2010' },
      query: { locale: 'fr', genres: ['sci-fi', 'drama'] },
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      '/api/films/inception-2010?locale=fr&genres=sci-fi&genres=drama',
    );
  });

  it('sends a JSON body', async () => {
    const fetchMock = mockFetch(respond(201, { id: 'x' }));
    await apiRequest(createThing, { body: { name: 'Salle 1' } });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"name":"Salle 1"}');
    expect(init?.headers).toMatchObject({ 'Content-Type': 'application/json' });
  });

  it('turns an error body into an ApiError with its code', async () => {
    mockFetch(respond(409, errorBody('SEAT_UNAVAILABLE', 'Taken', { seatIds: ['a'] })));
    const error = await apiRequest(getHealth).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: 'SEAT_UNAVAILABLE',
      details: { seatIds: ['a'] },
    });
  });

  it('reports an answer that is not an API error, such as a proxy failure', async () => {
    mockFetch(new Response('Bad gateway', { status: 502, statusText: 'Bad Gateway' }));
    const error = await apiRequest(getHealth).catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 502, code: 'INTERNAL_ERROR' });
  });

  it('rejects a response that breaks the contract', async () => {
    mockFetch(respond(200, { status: 'maybe' }));
    await expect(apiRequest(getHealth)).rejects.toThrow();
  });
});

describe('apiRequest when signed in', () => {
  it('sends the access token', async () => {
    setAccessToken('token-1');
    const fetchMock = mockFetch(respond(200, { status: 'ok', time: '2026-12-28T10:00:00+01:00' }));
    await apiRequest(getHealth);
    expect(headersOf(fetchMock.mock.calls[0])).toMatchObject({ Authorization: 'Bearer token-1' });
  });

  it('refreshes an expired token once and repeats the request', async () => {
    setAccessToken('old');
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(respond(401, errorBody('UNAUTHENTICATED', 'Expired')))
      .mockResolvedValueOnce(respond(200, { accessToken: 'new', user: ME }))
      .mockResolvedValueOnce(respond(200, { status: 'ok', time: '2026-12-28T10:00:00+01:00' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiRequest(getHealth)).resolves.toMatchObject({ status: 'ok' });
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/auth/refresh');
    const refresh = headersOf(fetchMock.mock.calls[1]);
    expect(refresh[CSRF_HEADER]).toBe(CSRF_HEADER_VALUE);
    expect(refresh.Authorization).toBeUndefined();
    expect(headersOf(fetchMock.mock.calls[2])).toMatchObject({ Authorization: 'Bearer new' });
    expect(getAccessToken()).toBe('new');
  });

  it('refreshes once for requests that fail together', async () => {
    setAccessToken('old');
    const fetchMock = vi.fn<typeof fetch>((input, init) => {
      const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
      if (input === '/api/auth/refresh') {
        return Promise.resolve(respond(200, { accessToken: 'new', user: ME }));
      }
      return Promise.resolve(
        auth === 'Bearer new'
          ? respond(200, { status: 'ok', time: '2026-12-28T10:00:00+01:00' })
          : respond(401, errorBody('UNAUTHENTICATED', 'Expired')),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    await Promise.all([apiRequest(getHealth), apiRequest(getHealth), apiRequest(getHealth)]);
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh')).toHaveLength(1);
  });

  it('ends the session when the refresh is refused', async () => {
    setAccessToken('old');
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(respond(401, errorBody('UNAUTHENTICATED', 'Expired')))
        .mockResolvedValueOnce(respond(401, errorBody('UNAUTHENTICATED', 'No session'))),
    );
    await expect(apiRequest(getHealth)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(ended).toHaveBeenCalledOnce();
    expect(getAccessToken()).toBeNull();
    off();
  });

  it('does not refresh for a guest', async () => {
    const fetchMock = mockFetch(respond(401, errorBody('UNAUTHENTICATED', 'Sign in')));
    await expect(apiRequest(getHealth)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('adds extra headers and reads a text answer', async () => {
    const fetchMock = mockFetch(
      new Response('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n', {
        status: 200,
        headers: { 'Content-Type': 'text/calendar' },
      }),
    );
    const text = await apiRequest(getBookingCalendar, {
      params: { id: ME.id },
      headers: { 'X-Test': 'yes' },
    });
    expect(text.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(headersOf(fetchMock.mock.calls[0])).toMatchObject({ 'X-Test': 'yes' });
  });
});

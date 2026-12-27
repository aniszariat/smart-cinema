import { defineEndpoint, errorBody, getHealth } from '@smart-cinema/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { ApiError, apiRequest } from './api';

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
});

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

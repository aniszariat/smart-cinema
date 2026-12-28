/**
 * Guest area: what a visitor can do without an account (docs/02 §6): the catalogue, seat maps,
 * checkouts (holds), popular films and the assistant, plus the demo films' generated images.
 * Requests are validated with the contract's schemas, like the API does, and answers are checked
 * against it before they are sent.
 */
import { backdropSvg, FILMS, posterSvg } from '@smart-cinema/demo-data';
import {
  addCheckoutSeats,
  createCheckout,
  getAssistantStatus,
  getCinema,
  getCinemas,
  getCinemaShowtimes,
  getCurrentCheckout,
  getFilm,
  getFilms,
  getFilmShowtimes,
  getGenres,
  getHealth,
  getRecommendations,
  getShowtime,
  getShowtimeSeats,
  LANGUAGE_HEADER,
  localeFromHeader,
  releaseCheckout,
  releaseCheckoutBeacon,
  removeCheckoutSeat,
  searchParamsToObject,
  sendAssistantMessage,
  validationErrorBody,
  type EndpointDefinition,
  type Locale,
} from '@smart-cinema/shared';
import { delay, http, HttpResponse, type HttpHandler } from 'msw';
import type { z } from 'zod';

import { mockPath, respond, respondError } from '../contract';
import { MockApiError } from '../server/errors';
import type { MockServer } from '../server/MockServer';

class InvalidRequest extends Error {
  readonly error: z.ZodError;

  constructor(error: z.ZodError) {
    super('Invalid request');
    this.error = error;
  }
}

/** Runs a handler body and turns mock errors into the API's error answers. */
async function run(work: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof MockApiError)
      return respondError(error.code, error.message, error.details);
    if (error instanceof InvalidRequest) {
      return HttpResponse.json(validationErrorBody(error.error), { status: 400 });
    }
    throw error;
  }
}

function localeOf(request: Request): Locale {
  return localeFromHeader(request.headers.get(LANGUAGE_HEADER));
}

function parseQuery<S extends z.ZodType>(schema: S, request: Request): z.output<S> {
  const result = schema.safeParse(searchParamsToObject(new URL(request.url).searchParams));
  if (!result.success) throw new InvalidRequest(result.error);
  return result.data;
}

async function parseBody<S extends z.ZodType>(schema: S, request: Request): Promise<z.output<S>> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    json = undefined;
  }
  const result = schema.safeParse(json);
  if (!result.success) throw new InvalidRequest(result.error);
  return result.data;
}

function param(
  params: Record<string, string | readonly string[] | undefined>,
  name: string,
): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

function svg(body: string): Response {
  return new HttpResponse(body, {
    headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' },
  });
}

function filmImage(file: string, draw: (film: (typeof FILMS)[number]) => string): Response {
  const film = FILMS.find((f) => `${f.slug}.svg` === file);
  return film ? svg(draw(film)) : new HttpResponse(null, { status: 404 });
}

export interface GuestHandlerOptions {
  /** How long the assistant "thinks", in ms: [min, max]. */
  assistantDelayMs?: readonly [number, number];
}

type WithQuery = EndpointDefinition & { query: z.ZodType };
type WithBody = EndpointDefinition & { body: z.ZodType };

export function createGuestHandlers(
  server: MockServer,
  options: GuestHandlerOptions = {},
): HttpHandler[] {
  const [minDelay, maxDelay] = options.assistantDelayMs ?? [900, 1400];
  const query = <E extends WithQuery>(endpoint: E, request: Request) =>
    parseQuery(endpoint.query, request) as z.output<E['query']>;
  const body = <E extends WithBody>(endpoint: E, request: Request) =>
    parseBody(endpoint.body, request) as Promise<z.output<E['body']>>;

  return [
    // The phase 0 sample request; the real endpoint comes with the API (B1-02).
    http.get(mockPath(getHealth), () =>
      respond(getHealth, { status: 'ok', time: new Date().toISOString() }),
    ),

    /* ---------- Catalogue ---------- */
    http.get(mockPath(getCinemas), ({ request }) =>
      run(() => respond(getCinemas, { cinemas: server.cinemas(localeOf(request)) })),
    ),
    http.get(mockPath(getCinema), ({ request, params }) =>
      run(() => respond(getCinema, server.cinema(param(params, 'slug'), localeOf(request)))),
    ),
    http.get(mockPath(getCinemaShowtimes), ({ request, params }) =>
      run(() =>
        respond(
          getCinemaShowtimes,
          server.cinemaShowtimes(
            param(params, 'slug'),
            query(getCinemaShowtimes, request),
            localeOf(request),
          ),
        ),
      ),
    ),
    http.get(mockPath(getGenres), ({ request }) =>
      run(() => respond(getGenres, { genres: server.genres(localeOf(request)) })),
    ),
    http.get(mockPath(getFilms), ({ request }) =>
      run(() =>
        respond(getFilms, { films: server.films(query(getFilms, request), localeOf(request)) }),
      ),
    ),
    http.get(mockPath(getFilm), ({ request, params }) =>
      run(() => respond(getFilm, server.film(param(params, 'slug'), localeOf(request)))),
    ),
    http.get(mockPath(getFilmShowtimes), ({ request, params }) =>
      run(() =>
        respond(
          getFilmShowtimes,
          server.filmShowtimes(
            param(params, 'slug'),
            query(getFilmShowtimes, request),
            localeOf(request),
          ),
        ),
      ),
    ),
    http.get(mockPath(getShowtime), ({ request, params }) =>
      run(() => respond(getShowtime, server.showtime(param(params, 'id'), localeOf(request)))),
    ),
    http.get(mockPath(getShowtimeSeats), ({ params }) =>
      run(() => respond(getShowtimeSeats, server.seatMap(param(params, 'id')))),
    ),
    http.get(mockPath(getRecommendations), ({ request }) =>
      run(() =>
        respond(
          getRecommendations,
          server.recommendations(query(getRecommendations, request), localeOf(request)),
        ),
      ),
    ),

    /* ---------- Checkouts ---------- */
    http.get(mockPath(getCurrentCheckout), ({ request }) =>
      run(() =>
        respond(getCurrentCheckout, { checkout: server.currentCheckout(localeOf(request)) }),
      ),
    ),
    http.post(mockPath(createCheckout), ({ request }) =>
      run(async () =>
        respond(
          createCheckout,
          server.createCheckout(await body(createCheckout, request), localeOf(request)),
          { status: 201 },
        ),
      ),
    ),
    http.post(mockPath(addCheckoutSeats), ({ request, params }) =>
      run(async () => {
        const { seatIds } = await body(addCheckoutSeats, request);
        return respond(
          addCheckoutSeats,
          server.addSeats(param(params, 'id'), seatIds, localeOf(request)),
        );
      }),
    ),
    http.delete(mockPath(removeCheckoutSeat), ({ request, params }) =>
      run(() =>
        respond(
          removeCheckoutSeat,
          server.removeSeat(param(params, 'id'), param(params, 'seatId'), localeOf(request)),
        ),
      ),
    ),
    http.delete(mockPath(releaseCheckout), ({ request, params }) =>
      run(() =>
        respond(releaseCheckout, server.releaseCheckout(param(params, 'id'), localeOf(request))),
      ),
    ),
    http.post(mockPath(releaseCheckoutBeacon), ({ request, params }) =>
      run(() => {
        server.releaseCheckout(param(params, 'id'), localeOf(request));
        return new HttpResponse(null, { status: 204 });
      }),
    ),

    /* ---------- Assistant ---------- */
    http.get(mockPath(getAssistantStatus), () =>
      run(() => respond(getAssistantStatus, server.assistantStatus())),
    ),
    http.post(mockPath(sendAssistantMessage), ({ request }) =>
      run(async () => {
        const message = await body(sendAssistantMessage, request);
        if (maxDelay > 0) await delay(minDelay + Math.random() * (maxDelay - minDelay));
        return respond(sendAssistantMessage, server.chat(message));
      }),
    ),

    /* ---------- Generated images (docs/02 §4.6) ---------- */
    http.get('/media/posters/:file', ({ params }) => filmImage(param(params, 'file'), posterSvg)),
    http.get('/media/backdrops/:file', ({ params }) =>
      filmImage(param(params, 'file'), backdropSvg),
    ),
  ];
}

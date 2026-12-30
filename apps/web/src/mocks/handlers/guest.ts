/**
 * Guest area: what a visitor can do without an account (docs/02 §6): the catalogue, seat maps,
 * checkouts (holds), popular films and the assistant, plus the demo films' generated images.
 * Requests are validated with the contract's schemas, like the API does, and answers are checked
 * against it before they are sent.
 */
import { backdropSvg, posterSvg, type DemoFilm } from '@smart-cinema/demo-data';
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
  getSimilarFilms,
  releaseCheckout,
  releaseCheckoutBeacon,
  removeCheckoutSeat,
  sendAssistantMessage,
} from '@smart-cinema/shared';
import { delay, http, HttpResponse, type HttpHandler } from 'msw';

import { mockPath, respond } from '../contract';
import type { MockServer } from '../server/MockServer';
import { body, localeOf, param, query, run } from './requests';

function svg(body: string): Response {
  return new HttpResponse(body, {
    headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' },
  });
}

/** A generated poster or backdrop, for the demo films and the films added in the back office. */
function filmImage(server: MockServer, file: string, draw: (film: DemoFilm) => string): Response {
  const film = server.catalogue.films.find((f) => `${f.demo.slug}.svg` === file);
  return film ? svg(draw(film.demo)) : new HttpResponse(null, { status: 404 });
}

export interface GuestHandlerOptions {
  /** How long the assistant "thinks", in ms: [min, max]. */
  assistantDelayMs?: readonly [number, number];
}

export function createGuestHandlers(
  server: MockServer,
  options: GuestHandlerOptions = {},
): HttpHandler[] {
  const [minDelay, maxDelay] = options.assistantDelayMs ?? [900, 1400];
  // Guest endpoints also serve signed-in customers: an Authorization header says who is asking.
  const viewer = (request: Request) => server.viewer(request.headers.get('Authorization'));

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
    http.get(mockPath(getShowtimeSeats), ({ request, params }) =>
      run(() => respond(getShowtimeSeats, server.seatMap(param(params, 'id'), viewer(request)))),
    ),
    http.get(mockPath(getRecommendations), ({ request }) =>
      run(() =>
        respond(
          getRecommendations,
          server.recommendations(
            query(getRecommendations, request),
            localeOf(request),
            viewer(request),
          ),
        ),
      ),
    ),
    http.get(mockPath(getSimilarFilms), ({ request, params }) =>
      run(() =>
        respond(
          getSimilarFilms,
          server.similarFilms(
            param(params, 'slug'),
            query(getSimilarFilms, request).limit,
            localeOf(request),
          ),
        ),
      ),
    ),

    /* ---------- Checkouts ---------- */
    http.get(mockPath(getCurrentCheckout), ({ request }) =>
      run(() =>
        respond(getCurrentCheckout, {
          checkout: server.currentCheckout(localeOf(request), viewer(request)),
        }),
      ),
    ),
    http.post(mockPath(createCheckout), ({ request }) =>
      run(async () =>
        respond(
          createCheckout,
          server.createCheckout(
            await body(createCheckout, request),
            localeOf(request),
            viewer(request),
          ),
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
    http.get(mockPath(getAssistantStatus), ({ request }) =>
      run(() => respond(getAssistantStatus, server.assistantStatus(viewer(request)))),
    ),
    http.post(mockPath(sendAssistantMessage), ({ request }) =>
      run(async () => {
        const asker = viewer(request);
        const message = await body(sendAssistantMessage, request);
        if (maxDelay > 0) await delay(minDelay + Math.random() * (maxDelay - minDelay));
        return respond(sendAssistantMessage, server.chat(message, asker));
      }),
    ),

    /* ---------- Generated images (docs/02 §4.6) ---------- */
    http.get('/media/posters/:file', ({ params }) =>
      filmImage(server, param(params, 'file'), posterSvg),
    ),
    http.get('/media/backdrops/:file', ({ params }) =>
      filmImage(server, param(params, 'file'), backdropSvg),
    ),
  ];
}

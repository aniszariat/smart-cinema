/**
 * Test helpers: the app's routes in a memory router, talking to the guest mock API through MSW in
 * Node, the same handlers the browser uses in development.
 */
import '../i18n';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, render } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterAll, afterEach, beforeAll } from 'vitest';

import { routes } from '../app/router';
import { handlersFor } from '../mocks/handlers';
import { MockServer, type MockServerOptions } from '../mocks/server/MockServer';

// Pages wait for a few requests in a row; leave room when the whole suite runs in parallel.
configure({ asyncUtilTimeout: 4000 });

// jsdom doesn't scroll; the router's scroll restoration calls this on every page.
window.scrollTo = () => undefined;

/** Starts the guest mock API for the tests of one file. No simulated visitors unless asked. */
export function startMockApi(options: MockServerOptions = {}) {
  const mock = new MockServer({ visitors: false, ...options });
  const server = setupServer(...handlersFor(['guest'], mock, { assistantDelayMs: [0, 0] }));
  beforeAll(() => {
    server.listen({ onUnhandledFrame: 'error' });
  });
  afterEach(() => {
    server.resetHandlers();
    localStorage.clear();
  });
  afterAll(() => {
    server.close();
  });
  return { mock, server };
}

/** Renders the app at a path; returns the router to check where it went. */
export function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, ...view };
}

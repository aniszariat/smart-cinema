/**
 * Test helpers: the app's routes in a memory router, talking to the mock API (guest, customer and
 * back office) through MSW in Node, the same handlers the browser uses in development.
 */
import '../i18n';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { configure, render } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterAll, afterEach, beforeAll } from 'vitest';

import { routes } from '../app/router';
import { AuthProvider } from '../features/auth/AuthProvider';
import { setRealtimeClientFactory } from '../lib/realtime';
import { setAccessToken } from '../lib/session';
import { handlersFor } from '../mocks/handlers';
import { MockRealtimeHub } from '../mocks/realtime/hub';
import { MockRealtimeClient } from '../mocks/realtime/MockRealtimeClient';
import { MockServer, type MockServerOptions } from '../mocks/server/MockServer';

// Pages wait for a few requests in a row; leave room when the whole suite runs in parallel,
// possibly beside the dev server (the test timeout in vite.config.ts leaves room for this).
configure({ asyncUtilTimeout: 8000 });

// jsdom doesn't scroll or match media queries; pages call these.
window.scrollTo = () => undefined;
Element.prototype.scrollIntoView = () => undefined;
window.matchMedia = (query: string) => {
  const list: Pick<
    MediaQueryList,
    'matches' | 'media' | 'onchange' | 'addEventListener' | 'removeEventListener' | 'dispatchEvent'
  > = {
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  };
  return list as MediaQueryList;
};

/**
 * Starts the mock API for the tests of one file, with its real-time events. No simulated visitors
 * unless asked. Each test starts signed out, with the demo customers as they were seeded.
 */
export function startMockApi(options: MockServerOptions = {}) {
  const hub = new MockRealtimeHub();
  const mock = new MockServer({ visitors: false, hub, ...options });
  setRealtimeClientFactory(() => new MockRealtimeClient(hub));
  const server = setupServer(
    ...handlersFor(['guest', 'customer', 'admin'], mock, { assistantDelayMs: [0, 0] }),
  );
  beforeAll(() => {
    server.listen({ onUnhandledFrame: 'error' });
  });
  afterEach(async () => {
    server.resetHandlers();
    setAccessToken(null);
    localStorage.clear();
    await mock.resetCustomers();
  });
  afterAll(() => {
    server.close();
  });
  return { mock, server, hub };
}

/** Renders the app at a path; returns the router to check where it went. */
export function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { router, queryClient, ...view };
}

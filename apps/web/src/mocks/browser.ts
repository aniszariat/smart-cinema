/**
 * Starts the mock API in the browser. Imported only in development (see main.tsx), so neither MSW
 * nor the mocks reach the production build (docs/02 §8.3).
 */
import { setupWorker } from 'msw/browser';

import { setRealtimeClientFactory } from '../lib/realtime';
import { parseMockAreas, type MockArea } from './areas';
import { createControls, readMockSettings } from './controls';
import { handlersFor } from './handlers';
import { mockRealtimeHub } from './realtime/hub';
import { MockRealtimeClient } from './realtime/MockRealtimeClient';
import { MockServer } from './server/MockServer';

export async function startMockApi(setting: string | undefined): Promise<MockArea[]> {
  const areas = parseMockAreas(setting);
  if (areas.length === 0) return areas;

  const server = new MockServer({ ...readMockSettings(localStorage), storage: localStorage });

  // Seat maps belong to the guest area, so its mock also simulates the real-time server:
  // expiry of holds and other visitors on open seat maps.
  if (areas.includes('guest')) {
    setRealtimeClientFactory(() => new MockRealtimeClient(mockRealtimeHub));
    setInterval(() => {
      server.tick();
    }, 1000);
  }
  window.scMock = createControls(server, areas);

  const worker = setupWorker(...handlersFor(areas, server));
  await worker.start({
    // Requests of areas that aren't mocked go on to the real API through the Vite proxy.
    onUnhandledFrame: 'bypass',
    // A page loads dozens of posters: logging each answer would bury real messages. The browser's
    // network panel still lists every request.
    quiet: true,
  });
  console.info(`[mock API] answering: ${areas.join(', ')}`);
  return areas;
}

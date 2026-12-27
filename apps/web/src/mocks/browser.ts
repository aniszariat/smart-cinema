/**
 * Starts the mock API in the browser. Imported only in development (see main.tsx), so neither MSW
 * nor the mocks reach the production build (docs/02 §8.3).
 */
import { setupWorker } from 'msw/browser';

import { setRealtimeClientFactory } from '../lib/realtime';
import { parseMockAreas, type MockArea } from './areas';
import { handlersFor } from './handlers';
import { mockRealtimeHub } from './realtime/hub';
import { MockRealtimeClient } from './realtime/MockRealtimeClient';

export async function startMockApi(setting: string | undefined): Promise<MockArea[]> {
  const areas = parseMockAreas(setting);
  if (areas.length === 0) return areas;

  // Seat maps belong to the guest area, so its mock also simulates the real-time server.
  if (areas.includes('guest')) {
    setRealtimeClientFactory(() => new MockRealtimeClient(mockRealtimeHub));
  }

  const worker = setupWorker(...handlersFor(areas));
  await worker.start({
    // Requests of areas that aren't mocked go on to the real API through the Vite proxy.
    onUnhandledFrame: 'bypass',
  });
  console.info(`[mock API] answering: ${areas.join(', ')}`);
  return areas;
}

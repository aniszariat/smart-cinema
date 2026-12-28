import type { HttpHandler } from 'msw';

import type { MockArea } from '../areas';
import type { MockServer } from '../server/MockServer';
import { adminHandlers } from './admin';
import { customerHandlers } from './customer';
import { createGuestHandlers, type GuestHandlerOptions } from './guest';

/** The handlers of the mocked areas; requests of other areas are left to the real API. */
export function handlersFor(
  areas: readonly MockArea[],
  server: MockServer,
  options: GuestHandlerOptions = {},
): HttpHandler[] {
  const groups: Record<MockArea, () => HttpHandler[]> = {
    guest: () => createGuestHandlers(server, options),
    customer: () => customerHandlers,
    admin: () => adminHandlers,
  };
  return areas.flatMap((area) => groups[area]());
}

import type { HttpHandler } from 'msw';

import type { MockArea } from '../areas';
import type { MockServer } from '../server/MockServer';
import { createAdminHandlers } from './admin';
import { createCustomerHandlers } from './customer';
import { createGuestHandlers, type GuestHandlerOptions } from './guest';

/** The handlers of the mocked areas; requests of other areas are left to the real API. */
export function handlersFor(
  areas: readonly MockArea[],
  server: MockServer,
  options: GuestHandlerOptions = {},
): HttpHandler[] {
  const groups: Record<MockArea, () => HttpHandler[]> = {
    guest: () => createGuestHandlers(server, options),
    customer: () => createCustomerHandlers(server),
    admin: () => createAdminHandlers(server),
  };
  return areas.flatMap((area) => groups[area]());
}

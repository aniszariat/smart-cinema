import type { HttpHandler } from 'msw';

import type { MockArea } from '../areas';
import { adminHandlers } from './admin';
import { customerHandlers } from './customer';
import { guestHandlers } from './guest';

const HANDLERS: Record<MockArea, HttpHandler[]> = {
  guest: guestHandlers,
  customer: customerHandlers,
  admin: adminHandlers,
};

/** The handlers of the mocked areas; requests of other areas are left to the real API. */
export function handlersFor(areas: readonly MockArea[]): HttpHandler[] {
  return areas.flatMap((area) => HANDLERS[area]);
}

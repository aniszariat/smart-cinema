/**
 * Guest area: what a visitor can do without an account. F1 adds the catalogue, seat map, checkouts
 * (holds), popular films and the assistant, following the contract written first in packages/shared.
 */
import { getHealth } from '@smart-cinema/shared';
import { http } from 'msw';

import { mockPath, respond } from '../contract';

export const guestHandlers = [
  // The phase 0 sample request; the real endpoint comes with the API (B1-02).
  http.get(mockPath(getHealth), () =>
    respond(getHealth, { status: 'ok', time: new Date().toISOString() }),
  ),
];

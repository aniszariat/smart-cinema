/** System endpoints. `/api/health` is the API's liveness check (phase B1-02) and the sample request of phase 0. */
import { z } from 'zod';

import { defineEndpoint } from '../endpoint';
import { isoDateTimeSchema } from '../primitives';

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  /** Server time, so the web app can show it is talking to a live API. */
  time: isoDateTimeSchema,
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const getHealth = defineEndpoint({
  method: 'GET',
  path: '/health',
  response: healthResponseSchema,
});

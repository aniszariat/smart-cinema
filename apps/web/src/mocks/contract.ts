/**
 * Helpers that keep mock handlers on the shared contract (docs/02 §8.3): paths come from the endpoint
 * definitions, and every answer is checked against the contract before it is sent.
 */
import {
  API_PREFIX,
  errorBody,
  errorStatus,
  type EndpointDefinition,
  type EndpointResponse,
  type ErrorCode,
} from '@smart-cinema/shared';
import { HttpResponse, type JsonBodyType } from 'msw';

/** `/films/:slug` → `/api/films/:slug`; MSW uses the same `:name` parameter syntax. */
export function mockPath(endpoint: EndpointDefinition): string {
  return `${API_PREFIX}${endpoint.path}`;
}

/** A successful answer. Throws if the data breaks the contract, so a mock can't drift from it. */
export function respond<E extends EndpointDefinition>(
  endpoint: E,
  data: EndpointResponse<E>,
  init?: ResponseInit,
) {
  return HttpResponse.json(endpoint.response.parse(data) as JsonBodyType, init);
}

/** An error answer with the status that belongs to its code (docs/02 §4.3). */
export function respondError(code: ErrorCode, message: string, details?: Record<string, unknown>) {
  return HttpResponse.json(errorBody(code, message, details), { status: errorStatus(code) });
}

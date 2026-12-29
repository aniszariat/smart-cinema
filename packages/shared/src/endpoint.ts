/**
 * How the contract describes an endpoint. Each area (catalogue, checkouts, auth, admin…) defines its
 * endpoints with `defineEndpoint` in `src/api/`. The web app's API client, the mock API and the API
 * all read the same definitions, so their shapes can't drift apart.
 */
import type { z } from 'zod';

import { API_PREFIX } from './constants';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface EndpointDefinition {
  method: HttpMethod;
  /** Path after `/api`, with `:name` parameters, e.g. `/films/:slug`. */
  path: `/${string}`;
  /** Query string parameters, if the endpoint takes any. */
  query?: z.ZodType;
  /** Request body, if the endpoint takes one. */
  body?: z.ZodType;
  /** Successful response body. */
  response: z.ZodType;
  /** `text` for a file such as a calendar event: the body is read as text, not JSON. */
  responseType?: 'json' | 'text';
}

export function defineEndpoint<const E extends EndpointDefinition>(endpoint: E): E {
  return endpoint;
}

export type EndpointResponse<E extends EndpointDefinition> = z.infer<E['response']>;
export type EndpointBody<E extends EndpointDefinition> = E['body'] extends z.ZodType
  ? z.input<E['body']>
  : never;
export type EndpointQuery<E extends EndpointDefinition> = E['query'] extends z.ZodType
  ? z.input<E['query']>
  : never;

/** `/films/:slug` → `{ slug: string }` */
export type PathParams<Path extends string> = Path extends `${string}:${infer Param}/${infer Rest}`
  ? Record<Param, string> & PathParams<`/${Rest}`>
  : Path extends `${string}:${infer Param}`
    ? Record<Param, string>
    : object;

/**
 * Fills the `:name` parameters and returns the full path with the `/api` prefix.
 * Parameter values are URL-encoded.
 */
export function buildPath<Path extends string>(path: Path, params: PathParams<Path>): string {
  const values = params as Record<string, string>;
  const filled = path.replace(/:([A-Za-z][A-Za-z0-9]*)/g, (_match, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`Missing path parameter "${name}" for ${path}`);
    return encodeURIComponent(value);
  });
  return `${API_PREFIX}${filled}`;
}

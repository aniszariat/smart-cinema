/**
 * API client: a `fetch` wrapper that reads the endpoint definitions of the shared contract
 * (docs/02 §8.2). Responses are validated against the contract, so a mock or API that drifts from
 * it fails loudly in development. Each request names the interface language, which the API answers
 * in (docs/02 §4.5).
 *
 * Signed in, each request carries the access token. When the API answers 401 UNAUTHENTICATED (the
 * token expired), the client refreshes the session once and repeats the request once; if the
 * refresh is refused, the session has ended and the error goes to the caller (docs/02 §5).
 */
import {
  apiErrorSchema,
  buildPath,
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  type EndpointBody,
  type EndpointDefinition,
  type EndpointQuery,
  type EndpointResponse,
  type ErrorCode,
  LANGUAGE_HEADER,
  type Locale,
  type PathParams,
  refreshSession as refreshEndpoint,
} from '@smart-cinema/shared';

import { endSession, getAccessToken, refreshSession, setRefresher } from './session';

/** An error answer from the API, with its stable code (docs/02 §4.3). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: Record<string, unknown> | undefined;

  constructor(status: number, code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type ParamsOption<E extends EndpointDefinition> = keyof PathParams<E['path']> extends never
  ? { params?: undefined }
  : { params: PathParams<E['path']> };

export type RequestOptions<E extends EndpointDefinition> = ParamsOption<E> & {
  query?: EndpointQuery<E>;
  body?: EndpointBody<E>;
  /** Language of the texts in the answer; query keys include it, so a switch refetches. */
  language?: Locale;
  signal?: AbortSignal;
  /** Extra headers, such as `Idempotency-Key`. */
  headers?: Record<string, string>;
  /** False for the session endpoints themselves: no token, no refresh. */
  auth?: boolean;
};

type QueryValue = string | number | boolean | null | undefined;

function queryString(query: unknown): string {
  if (query === undefined || query === null) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query as Record<string, QueryValue | QueryValue[]>)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && item !== null) search.append(key, String(item));
    }
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function toApiError(response: Response, json: unknown): ApiError {
  const parsed = apiErrorSchema.safeParse(json);
  if (parsed.success) {
    const { code, message, details } = parsed.data.error;
    return new ApiError(response.status, code, message, details);
  }
  // Not an API error body, e.g. the dev proxy answering while the API isn't running.
  return new ApiError(response.status, 'INTERNAL_ERROR', response.statusText || 'Request failed');
}

export async function apiRequest<E extends EndpointDefinition>(
  endpoint: E,
  ...[options]: keyof PathParams<E['path']> extends never
    ? [options?: RequestOptions<E>]
    : [options: RequestOptions<E>]
): Promise<EndpointResponse<E>> {
  const params = (options?.params ?? {}) as PathParams<E['path']>;
  const url = buildPath(endpoint.path, params) + queryString(options?.query);
  const hasBody = options?.body !== undefined;
  const useAuth = options?.auth !== false;
  const text = endpoint.responseType === 'text';

  const send = (token: string | null) =>
    fetch(url, {
      method: endpoint.method,
      headers: {
        Accept: text ? 'text/plain, text/calendar' : 'application/json',
        ...(options?.language ? { [LANGUAGE_HEADER]: options.language } : {}),
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options?.headers,
      },
      body: hasBody ? JSON.stringify(options.body) : undefined,
      signal: options?.signal,
    });

  const token = useAuth ? getAccessToken() : null;
  let response = await send(token);

  if (!response.ok) {
    let error = toApiError(response, await readJson(response));
    if (token && error.code === 'UNAUTHENTICATED') {
      const session = await refreshSession();
      if (!session) {
        endSession();
        throw error;
      }
      response = await send(session.accessToken);
      if (!response.ok) {
        error = toApiError(response, await readJson(response));
        if (error.code === 'UNAUTHENTICATED') endSession();
        throw error;
      }
    } else {
      throw error;
    }
  }

  const data = text ? await response.text() : await readJson(response);
  return endpoint.response.parse(data) as EndpointResponse<E>;
}

/** The session endpoints change state from the cookie alone, so they carry the CSRF header. */
export const CSRF_HEADERS = { [CSRF_HEADER]: CSRF_HEADER_VALUE };

setRefresher(async () => {
  try {
    return await apiRequest(refreshEndpoint, { headers: CSRF_HEADERS, auth: false });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

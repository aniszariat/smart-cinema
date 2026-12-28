/**
 * API client: a `fetch` wrapper that reads the endpoint definitions of the shared contract
 * (docs/02 §8.2). Responses are validated against the contract, so a mock or API that drifts from
 * it fails loudly in development. Each request names the interface language, which the API answers
 * in (docs/02 §4.5). The bearer token and the one-time refresh on 401 come in F2.
 */
import {
  apiErrorSchema,
  buildPath,
  type EndpointBody,
  type EndpointDefinition,
  type EndpointQuery,
  type EndpointResponse,
  type ErrorCode,
  LANGUAGE_HEADER,
  type Locale,
  type PathParams,
} from '@smart-cinema/shared';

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

export async function apiRequest<E extends EndpointDefinition>(
  endpoint: E,
  ...[options]: keyof PathParams<E['path']> extends never
    ? [options?: RequestOptions<E>]
    : [options: RequestOptions<E>]
): Promise<EndpointResponse<E>> {
  const params = (options?.params ?? {}) as PathParams<E['path']>;
  const url = buildPath(endpoint.path, params) + queryString(options?.query);
  const hasBody = options?.body !== undefined;

  const response = await fetch(url, {
    method: endpoint.method,
    headers: {
      Accept: 'application/json',
      ...(options?.language ? { [LANGUAGE_HEADER]: options.language } : {}),
      ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
    },
    body: hasBody ? JSON.stringify(options.body) : undefined,
    signal: options?.signal,
  });

  const json = await readJson(response);

  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(json);
    if (parsed.success) {
      const { code, message, details } = parsed.data.error;
      throw new ApiError(response.status, code, message, details);
    }
    // Not an API error body, e.g. the dev proxy answering while the API isn't running.
    throw new ApiError(response.status, 'INTERNAL_ERROR', response.statusText || 'Request failed');
  }

  return endpoint.response.parse(json) as EndpointResponse<E>;
}

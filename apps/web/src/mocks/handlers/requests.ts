/**
 * Request helpers of the mock handlers: they validate requests with the contract's schemas, like the
 * API does, and turn mock errors into the API's error answers.
 */
import {
  LANGUAGE_HEADER,
  localeFromHeader,
  searchParamsToObject,
  validationErrorBody,
  type EndpointDefinition,
  type Locale,
} from '@smart-cinema/shared';
import { HttpResponse } from 'msw';
import type { z } from 'zod';

import { respondError } from '../contract';
import { MockApiError } from '../server/errors';

class InvalidRequest extends Error {
  readonly error: z.ZodError;

  constructor(error: z.ZodError) {
    super('Invalid request');
    this.error = error;
  }
}

/** Runs a handler body and turns mock errors into the API's error answers. */
export async function run(work: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof MockApiError)
      return respondError(error.code, error.message, error.details);
    if (error instanceof InvalidRequest) {
      return HttpResponse.json(validationErrorBody(error.error), { status: 400 });
    }
    throw error;
  }
}

export function localeOf(request: Request): Locale {
  return localeFromHeader(request.headers.get(LANGUAGE_HEADER));
}

function parseQuery<S extends z.ZodType>(schema: S, request: Request): z.output<S> {
  const result = schema.safeParse(searchParamsToObject(new URL(request.url).searchParams));
  if (!result.success) throw new InvalidRequest(result.error);
  return result.data;
}

async function parseBody<S extends z.ZodType>(schema: S, request: Request): Promise<z.output<S>> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    json = undefined;
  }
  const result = schema.safeParse(json);
  if (!result.success) throw new InvalidRequest(result.error);
  return result.data;
}

/** Validates a value that isn't the body or query, e.g. a header. */
export function parseValue<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new InvalidRequest(result.error);
  return result.data;
}

type WithQuery = EndpointDefinition & { query: z.ZodType };
type WithBody = EndpointDefinition & { body: z.ZodType };

export function query<E extends WithQuery>(endpoint: E, request: Request): z.output<E['query']> {
  return parseQuery(endpoint.query, request) as z.output<E['query']>;
}

export function body<E extends WithBody>(
  endpoint: E,
  request: Request,
): Promise<z.output<E['body']>> {
  return parseBody(endpoint.body, request) as Promise<z.output<E['body']>>;
}

export function param(
  params: Record<string, string | readonly string[] | undefined>,
  name: string,
): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

export function noContent(): Response {
  return new HttpResponse(null, { status: 204 });
}

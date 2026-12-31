import type { ErrorCode } from '@smart-cinema/shared';

/** An error the mock API answers with, as the API does (docs/02 §4.3). */
export class MockApiError extends Error {
  readonly code: ErrorCode;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'MockApiError';
    this.code = code;
    this.details = details;
  }
}

export function notFound(what: string): MockApiError {
  return new MockApiError('NOT_FOUND', `${what} was not found.`);
}

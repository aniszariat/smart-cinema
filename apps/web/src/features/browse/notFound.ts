import { ApiError } from '../../lib/api';

/** The API said the film or cinema doesn't exist: the page shows "Page not found". */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'NOT_FOUND';
}

/**
 * The signed-in session (docs/02 §5): the access token lives in memory only, never in storage. The
 * refresh token is an httpOnly cookie the browser sends to `/api/auth`, so this module can't read
 * it: it asks the API for a new access token instead. Refreshes share one request, so several
 * requests failing at once refresh once.
 */
import type { Session } from '@smart-cinema/shared';

let accessToken: string | null = null;
let refreshing: Promise<Session | null> | null = null;
let refresher: (() => Promise<Session | null>) | null = null;
const endedListeners = new Set<() => void>();
const refreshedListeners = new Set<(session: Session) => void>();

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/** How to refresh: set by the API client, which knows the endpoint (avoids a circular import). */
export function setRefresher(refresh: () => Promise<Session | null>): void {
  refresher = refresh;
}

/** A new access token from the refresh cookie, or null when there is no session any more. */
export function refreshSession(): Promise<Session | null> {
  if (!refresher) return Promise.resolve(null);
  refreshing ??= refresher()
    .then((session) => {
      setAccessToken(session?.accessToken ?? null);
      if (session) for (const listener of refreshedListeners) listener(session);
      return session;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Called when a request finds the session gone (refresh refused): the app shows the visitor signed out. */
export function onSessionEnded(listener: () => void): () => void {
  endedListeners.add(listener);
  return () => endedListeners.delete(listener);
}

export function endSession(): void {
  setAccessToken(null);
  for (const listener of endedListeners) listener();
}

/** Called after every successful refresh, with the account it belongs to. */
export function onSessionRefreshed(listener: (session: Session) => void): () => void {
  refreshedListeners.add(listener);
  return () => refreshedListeners.delete(listener);
}

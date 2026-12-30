import {
  register as registerEndpoint,
  signIn as signInEndpoint,
  signOut as signOutEndpoint,
  updateMe,
  type Me,
  type RegisterBody,
  type Session,
} from '@smart-cinema/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { currentTheme, setTheme, subscribeTheme } from '../../app/preferences';
import { apiRequest, CSRF_HEADERS } from '../../lib/api';
import {
  endSession,
  onSessionEnded,
  onSessionRefreshed,
  refreshSession,
  setAccessToken,
} from '../../lib/session';
import {
  ADMIN_QUERY,
  AuthContext,
  CUSTOMER_QUERY,
  type Auth,
  type AuthStatus,
} from './authContext';

/**
 * Who is signed in (docs/02 §5). On page load a silent refresh asks the API whether the refresh
 * cookie still holds a session; until it answers, the status is `loading`. Signing in or out
 * refetches what the visitor sees, since recommendations, holds and the assistant depend on who
 * asks, and forgets the customer's own data on sign-out.
 *
 * Signed in, the profile's theme applies, and a theme change is saved to the profile.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUserState] = useState<Me | null>(null);
  const userRef = useRef<Me | null>(null);

  const setUser = useCallback((next: Me | null) => {
    userRef.current = next;
    setUserState(next);
  }, []);

  const begin = useCallback(
    (session: Session, applyTheme: boolean) => {
      setAccessToken(session.accessToken);
      setUser(session.user);
      setStatus('signedIn');
      if (applyTheme && currentTheme() !== session.user.theme) setTheme(session.user.theme);
      void queryClient.invalidateQueries();
    },
    [queryClient, setUser],
  );

  const forget = useCallback(() => {
    setUser(null);
    setStatus('signedOut');
    queryClient.removeQueries({ queryKey: [CUSTOMER_QUERY] });
    queryClient.removeQueries({ queryKey: [ADMIN_QUERY] });
    void queryClient.invalidateQueries();
  }, [queryClient, setUser]);

  // Silent refresh on page load, and the session ending or renewing during a request.
  useEffect(() => {
    let live = true;
    refreshSession()
      .then((session) => {
        if (!live) return;
        if (session) begin(session, true);
        else setStatus('signedOut');
      })
      .catch(() => {
        if (live) setStatus('signedOut');
      });
    const offEnded = onSessionEnded(() => {
      if (userRef.current) forget();
    });
    const offRefreshed = onSessionRefreshed((session) => {
      if (userRef.current) setUser(session.user);
    });
    return () => {
      live = false;
      offEnded();
      offRefreshed();
    };
  }, [begin, forget, setUser]);

  // A theme change while signed in is saved to the profile.
  useEffect(
    () =>
      subscribeTheme(() => {
        const me = userRef.current;
        const theme = currentTheme();
        if (!me || me.theme === theme) return;
        setUser({ ...me, theme });
        apiRequest(updateMe, { body: { theme } }).then(setUser, () => undefined);
      }),
    [setUser],
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const session = await apiRequest(signInEndpoint, {
        body: { email, password },
        auth: false,
      });
      begin(session, true);
      return session.user;
    },
    [begin],
  );

  const register = useCallback(
    async (body: RegisterBody) => {
      const session = await apiRequest(registerEndpoint, { body, auth: false });
      begin(session, false);
      // A new account keeps the theme the visitor already chose.
      const theme = currentTheme();
      if (session.user.theme !== theme) {
        apiRequest(updateMe, { body: { theme } }).then(setUser, () => undefined);
      }
      return session.user;
    },
    [begin, setUser],
  );

  const signOut = useCallback(async () => {
    try {
      await apiRequest(signOutEndpoint, { headers: CSRF_HEADERS });
    } finally {
      endSession();
      forget();
    }
  }, [forget]);

  const value = useMemo<Auth>(
    () => ({ status, user, signIn, register, signOut, setUser }),
    [status, user, signIn, register, signOut, setUser],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

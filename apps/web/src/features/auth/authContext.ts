import type { Me, RegisterBody } from '@smart-cinema/shared';
import { createContext, use } from 'react';

export type AuthStatus = 'loading' | 'signedIn' | 'signedOut';

export interface Auth {
  /** `loading` until the silent refresh on page load has answered. */
  status: AuthStatus;
  user: Me | null;
  signIn: (email: string, password: string) => Promise<Me>;
  register: (body: RegisterBody) => Promise<Me>;
  signOut: () => Promise<void>;
  /** After a profile change answered with the new account. */
  setUser: (user: Me) => void;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth needs an AuthProvider');
  return auth;
}

/** Query keys of the signed-in customer's data start with this; signing out forgets them. */
export const CUSTOMER_QUERY = 'customer';

/** Query keys of the back office and the scanner start with this; signing out forgets them too. */
export const ADMIN_QUERY = 'admin';

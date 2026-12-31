import type { Me } from '@smart-cinema/shared';
import { createContext, useContext } from 'react';

export type AuthTab = 'signIn' | 'register';

export interface AuthSheetOptions {
  /** Why the sheet opened outside the checkout, e.g. "Sign in to keep a watchlist". */
  note?: string;
  /** Runs once the visitor is signed in, e.g. adding the film to the watchlist. */
  onSignedIn?: (user: Me) => void;
}

export interface AuthSheet {
  /** Opens the sign-in / register sheet on a tab (docs/01 P-02). */
  open: (tab?: AuthTab, options?: AuthSheetOptions) => void;
}

export const AuthSheetContext = createContext<AuthSheet | null>(null);

export function useAuthSheet(): AuthSheet {
  const sheet = useContext(AuthSheetContext);
  if (!sheet) throw new Error('useAuthSheet needs an AuthSheetProvider');
  return sheet;
}

import { createContext, useContext } from 'react';

export type AuthTab = 'signIn' | 'register';

export interface AuthSheet {
  /** Opens the sign-in / register sheet on a tab (docs/01 P-02). */
  open: (tab?: AuthTab) => void;
}

export const AuthSheetContext = createContext<AuthSheet | null>(null);

export function useAuthSheet(): AuthSheet {
  const sheet = useContext(AuthSheetContext);
  if (!sheet) throw new Error('useAuthSheet needs an AuthSheetProvider');
  return sheet;
}

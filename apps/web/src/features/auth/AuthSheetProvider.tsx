import type { Me } from '@smart-cinema/shared';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useToast } from '../../components/toastContext';
import { useHold } from '../booking/hold';
import { AuthSheet, type SheetView } from './AuthSheet';
import { AuthSheetContext, type AuthSheetOptions, type AuthTab } from './authSheetContext';

/** One sign-in sheet for the whole app: the header, the phone menu and the checkout open it. */
export function AuthSheetProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { deadline } = useHold();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<SheetView>('signIn');
  const [options, setOptions] = useState<AuthSheetOptions>({});
  const opener = useRef<Element | null>(null);
  const show = useCallback((next: AuthTab = 'signIn', how: AuthSheetOptions = {}) => {
    opener.current = document.activeElement;
    setView(next);
    setOptions(how);
    setOpen(true);
  }, []);
  // Opened by the page itself (the checkout) or from a menu that has since closed: no button to go
  // back to, so focus goes to the start of the page content.
  const returnFocus = useCallback((event: Event) => {
    const element = opener.current;
    if (element instanceof HTMLElement && element.isConnected && element !== document.body) return;
    event.preventDefault();
    document.getElementById('main')?.focus();
  }, []);
  const signedIn = (user: Me, how: AuthTab) => {
    setOpen(false);
    if (how === 'register') toast(t('auth.welcome', { email: user.email }), { tone: 'success' });
    else if (deadline !== null) toast(t('auth.signedInHold'), { tone: 'success' });
    else toast(t('auth.signedIn', { email: user.email }), { tone: 'success' });
    options.onSignedIn?.(user);
  };
  const value = useMemo(() => ({ open: show }), [show]);
  return (
    <AuthSheetContext value={value}>
      {children}
      <AuthSheet
        open={open}
        view={view}
        note={options.note}
        onOpenChange={setOpen}
        onViewChange={setView}
        onSignedIn={signedIn}
        onCloseAutoFocus={returnFocus}
      />
    </AuthSheetContext>
  );
}

import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';

import { AuthSheet } from './AuthSheet';
import { AuthSheetContext, type AuthTab } from './authSheetContext';

/** One sign-in sheet for the whole app: the header, the phone menu and the checkout open it. */
export function AuthSheetProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<AuthTab>('signIn');
  const opener = useRef<Element | null>(null);
  const show = useCallback((next: AuthTab = 'signIn') => {
    opener.current = document.activeElement;
    setTab(next);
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
  const value = useMemo(() => ({ open: show }), [show]);
  return (
    <AuthSheetContext value={value}>
      {children}
      <AuthSheet
        open={open}
        tab={tab}
        onOpenChange={setOpen}
        onTabChange={setTab}
        onCloseAutoFocus={returnFocus}
      />
    </AuthSheetContext>
  );
}

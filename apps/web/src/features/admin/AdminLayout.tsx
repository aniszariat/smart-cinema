import './i18n';

import type { Me } from '@smart-cinema/shared';
import { Dialog as RadixDialog } from 'radix-ui';
import { Suspense, useCallback, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, Navigate, Outlet } from 'react-router';

import { useLocale } from '../../app/language';
import { PageLoading } from '../../app/PageLoading';
import { buttonClass } from '../../components/buttonClass';
import { cx } from '../../components/cx';
import { IconButton } from '../../components/IconButton';
import { focusSelf, overlayClass } from '../../components/overlay';
import { SignInPage } from '../auth/AuthPages';
import { useAuth } from '../auth/authContext';
import { useAdminT } from './i18n';
import { canOpen, type AdminSection } from './navigation';
import { readAdminPreferences, writeAdminPreferences } from './preferences';
import { AdminScopeContext, useAdminScope, type AdminScope, type BackOfficeRole } from './scope';
import { AdminNotice } from './shell/AdminNotice';
import { Sidebar } from './shell/Sidebar';
import { Topbar } from './shell/Topbar';

/**
 * The back office under `/:lang/admin` (docs/02 §8.1), loaded only when opened. Signed out, the
 * sign-in form takes its place; door staff go to the scanner; customers are told it's for staff.
 */
export function AdminLayout() {
  const { t } = useAdminT();
  const lang = useLocale();
  const auth = useAuth();

  if (auth.status === 'loading') return <PageLoading />;
  if (!auth.user) return <SignInPage gate={t('gate.signIn')} staff />;
  const { role } = auth.user;
  if (role === 'door_staff') return <Navigate to={`/${lang}/staff/scan`} replace />;
  if (role === 'customer') {
    return (
      <AdminNotice
        icon="lock"
        title={t('gate.customerTitle')}
        action={
          <Link to={`/${lang}`} className={buttonClass({ variant: 'secondary', block: true })}>
            {t('gate.toSite')}
          </Link>
        }
      >
        {t('gate.customerBody')}
      </AdminNotice>
    );
  }
  return <AdminShell user={auth.user} role={role} />;
}

/** Moves keyboard focus past the menu to the page content. */
function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  document.getElementById('main')?.focus();
}

function AdminShell({ user, role }: { user: Me; role: BackOfficeRole }) {
  const { t } = useAdminT();
  const [preferences] = useState(readAdminPreferences);
  const [chosenCinema, setChosenCinema] = useState(preferences.cinemaId);
  const [collapsed, setCollapsed] = useState(preferences.collapsed ?? false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const setCinemaId = useCallback((cinemaId: string | undefined) => {
    setChosenCinema(cinemaId);
    writeAdminPreferences({ cinemaId });
  }, []);
  const isSuper = role === 'super_admin';
  const scope = useMemo<AdminScope>(
    () => ({
      user,
      role,
      isSuper,
      cinemaId: isSuper ? chosenCinema : (user.cinema?.id ?? undefined),
      setCinemaId,
    }),
    [user, role, isSuper, chosenCinema, setCinemaId],
  );

  return (
    <AdminScopeContext value={scope}>
      <a
        href="#main"
        onClick={skipToContent}
        className="fixed start-2 -top-16 z-50 rounded-control border border-border-strong bg-surface-raised px-3.5 py-2.5 text-text no-underline focus:top-2"
      >
        {t('skip')}
      </a>
      <div className="flex min-h-dvh">
        <aside
          className={cx(
            'sticky top-0 hidden h-dvh shrink-0 overflow-y-auto border-e border-border bg-surface [scrollbar-width:thin] lg:block',
            collapsed ? 'w-18' : 'w-58',
          )}
        >
          <Sidebar
            collapsed={collapsed}
            onToggle={() => {
              setCollapsed(!collapsed);
              writeAdminPreferences({ collapsed: !collapsed });
            }}
          />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar
            onOpenMenu={() => {
              setDrawerOpen(true);
            }}
          />
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
      <NavDrawer open={drawerOpen} onOpenChange={setDrawerOpen} />
    </AdminScopeContext>
  );
}

/** Under 1024 px the menu opens as a panel from the start side. */
function NavDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useAdminT();
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={overlayClass} />
        <RadixDialog.Content
          onOpenAutoFocus={focusSelf}
          aria-describedby={undefined}
          className="fixed inset-y-0 start-0 z-50 w-[min(18rem,85vw)] animate-fade-in overflow-y-auto border-e border-border bg-surface text-text shadow-raised outline-none data-[state=closed]:animate-none"
        >
          <RadixDialog.Title className="sr-only">{t('nav.label')}</RadixDialog.Title>
          <RadixDialog.Close asChild>
            <IconButton
              icon="close"
              label={t('common.close', { ns: 'translation' })}
              className="absolute end-2 top-3"
            />
          </RadixDialog.Close>
          <Sidebar
            onNavigate={() => {
              onOpenChange(false);
            }}
          />
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/** A page only some roles open: the others see why, inside the back office. */
export function SectionGuard({
  section,
  children,
}: {
  section: AdminSection;
  children: ReactNode;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const { role } = useAdminScope();
  if (canOpen(role, section)) return children;
  return (
    <AdminNotice
      icon="lock"
      title={t('gate.forbiddenTitle')}
      action={
        <Link to={`/${lang}/admin`} className={buttonClass({ variant: 'secondary', block: true })}>
          {t('gate.toDashboard')}
        </Link>
      }
    >
      {t('gate.forbiddenBody')}
    </AdminNotice>
  );
}

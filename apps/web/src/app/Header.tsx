import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router';

import { cx } from '../components/cx';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { useAuth } from '../features/auth/authContext';
import { useAuthSheet } from '../features/auth/authSheetContext';
import { HoldChip } from '../features/booking/HoldChip';
import { AccountMenu } from './AccountMenu';
import { useLocale } from './language';
import { LanguageMenu } from './LanguageMenu';
import { MobileMenu } from './MobileMenu';
import { ThemeToggle } from './ThemeToggle';

/** Moves keyboard focus past the header to the page content. */
function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  document.getElementById('main')?.focus();
}

export function Header() {
  const { t } = useTranslation();
  const lang = useLocale();
  const sheet = useAuthSheet();
  const { status, user } = useAuth();
  return (
    <>
      <a
        href="#main"
        onClick={skipToContent}
        className="fixed start-2 -top-16 z-50 rounded-control border border-border-strong bg-surface-raised px-3.5 py-2.5 text-text no-underline focus:top-2"
      >
        {t('header.skip')}
      </a>
      <header className="sticky top-0 z-20 border-b border-border bg-bg">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Link to={`/${lang}`} aria-label={t('app.name')} className="shrink-0 no-underline">
            <Logo />
          </Link>
          <nav aria-label={t('nav.main')} className="ms-4 hidden gap-1 md:flex">
            {(['films', 'cinemas'] as const).map((page) => (
              <NavLink
                key={page}
                to={`/${lang}/${page}`}
                className={({ isActive }) =>
                  cx(
                    'group inline-flex min-h-11 items-center rounded-control px-3 font-medium no-underline hover:bg-hover hover:text-text',
                    isActive ? 'text-text' : 'text-muted',
                  )
                }
              >
                <span className="border-b-2 border-transparent py-1 group-aria-[current=page]:border-brand">
                  {t(`nav.${page}`)}
                </span>
              </NavLink>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-1.5">
            <HoldChip />
            <div className="hidden items-center gap-1.5 md:flex">
              <LanguageMenu />
              <ThemeToggle />
              {user && <AccountMenu user={user} />}
              {status === 'signedOut' && (
                <Button
                  size="sm"
                  className="ms-1.5"
                  aria-haspopup="dialog"
                  onClick={() => {
                    sheet.open('signIn');
                  }}
                >
                  {t('header.signIn')}
                </Button>
              )}
            </div>
            <div className="md:hidden">
              <MobileMenu />
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

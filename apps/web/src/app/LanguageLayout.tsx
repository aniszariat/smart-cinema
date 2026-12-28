import { isLocale, isRtl, type Locale } from '@smart-cinema/shared';
import { Direction } from 'radix-ui';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, Outlet, useLocation, useParams } from 'react-router';

import { Logo } from '../components/Logo';
import { detectLanguage } from './language';

/**
 * Wraps every page under `/:lang`. A path without a valid language (for example `/films`) is
 * redirected to the same path under the detected language (`/fr/films`).
 */
export function LanguageLayout() {
  const { lang } = useParams();
  const location = useLocation();

  if (!isLocale(lang)) {
    const target = `/${detectLanguage()}${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={target} replace />;
  }

  return <LocalizedShell lang={lang} />;
}

function LocalizedShell({ lang }: { lang: Locale }) {
  const { t, i18n } = useTranslation();
  const dir = isRtl(lang) ? 'rtl' : 'ltr';

  useEffect(() => {
    void i18n.changeLanguage(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [i18n, lang, dir]);

  return (
    // Radix components (tabs, menus, segmented controls) follow the language's direction.
    <Direction.Provider dir={dir}>
      <div className="min-h-dvh">
        <header className="border-b border-border">
          <div className="mx-auto flex h-16 max-w-7xl items-center px-4">
            <Link to={`/${lang}`} aria-label={t('app.name')} className="no-underline">
              <Logo />
            </Link>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-7xl px-4 py-8">
          <Outlet />
        </main>
      </div>
    </Direction.Provider>
  );
}

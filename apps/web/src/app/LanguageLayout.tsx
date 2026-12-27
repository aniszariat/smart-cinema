import { isLocale, isRtl, type Locale } from '@smart-cinema/shared';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, Outlet, useLocation, useParams } from 'react-router';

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

  useEffect(() => {
    void i18n.changeLanguage(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr';
  }, [i18n, lang]);

  return (
    <div className="min-h-dvh">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-7xl items-center px-4 py-3">
          <Link to={`/${lang}`} className="text-lg font-semibold text-text no-underline">
            {t('app.name')}
          </Link>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-7xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}

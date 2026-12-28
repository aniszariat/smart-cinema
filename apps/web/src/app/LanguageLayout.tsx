import { isLocale, isRtl, type Locale } from '@smart-cinema/shared';
import { Direction } from 'radix-ui';
import { useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, useLocation, useParams } from 'react-router';

import { ToastProvider } from '../components/Toast';
import { TooltipProvider } from '../components/Tooltip';
import { Footer } from './Footer';
import { Header } from './Header';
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
  const { i18n } = useTranslation();
  const dir = isRtl(lang) ? 'rtl' : 'ltr';

  // Before the browser paints, so a language switch never shows a frame in the old language.
  useLayoutEffect(() => {
    if (i18n.language !== lang) void i18n.changeLanguage(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [i18n, lang, dir]);

  return (
    // Radix components (tabs, menus, segmented controls) follow the language's direction.
    <Direction.Provider dir={dir}>
      <TooltipProvider>
        <ToastProvider>
          <div className="flex min-h-dvh flex-col">
            <Header />
            <main id="main" tabIndex={-1} className="flex-1 outline-none">
              <Outlet />
            </main>
            <Footer />
          </div>
        </ToastProvider>
      </TooltipProvider>
    </Direction.Provider>
  );
}

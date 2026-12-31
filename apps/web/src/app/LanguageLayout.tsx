import { isLocale, isRtl, type Locale } from '@smart-cinema/shared';
import { Direction } from 'radix-ui';
import { Suspense, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, ScrollRestoration, useLocation, useParams } from 'react-router';

import { ToastProvider } from '../components/Toast';
import { TooltipProvider } from '../components/Tooltip';
import { detectLanguage } from './language';
import { PageLoading } from './PageLoading';

/**
 * Wraps every page under `/:lang`: the customer site, the back office and the ticket scanner. A
 * path without a valid language (for example `/films`) is redirected to the same path under the
 * detected language (`/fr/films`).
 */
export function LanguageLayout() {
  const { lang } = useParams();
  const location = useLocation();

  if (!isLocale(lang)) {
    const target = `/${detectLanguage()}${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={target} replace />;
  }

  return <LocalizedRoot lang={lang} />;
}

function LocalizedRoot({ lang }: { lang: Locale }) {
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
          {/* The back office and the scanner load their own code first (docs/02 §8.2). */}
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
          {/*
            New pages open at the top; back and forward return to where the visitor was. The first
            page of a visit has no history key of its own ("default"), so its address stands in:
            otherwise every first page would share one saved position.
          */}
          <ScrollRestoration
            getKey={(location) =>
              location.key === 'default' ? location.pathname + location.search : location.key
            }
          />
        </ToastProvider>
      </TooltipProvider>
    </Direction.Provider>
  );
}

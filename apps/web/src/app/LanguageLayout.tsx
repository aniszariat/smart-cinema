import { isLocale, isRtl, type Locale } from '@smart-cinema/shared';
import { Direction } from 'radix-ui';
import { Suspense, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, ScrollRestoration, useLocation, useParams } from 'react-router';

import { Spinner } from '../components/Spinner';
import { ToastProvider } from '../components/Toast';
import { TooltipProvider } from '../components/Tooltip';
import { Assistant } from '../features/assistant/Assistant';
import { AuthSheetProvider } from '../features/auth/AuthSheetProvider';
import { HoldProvider } from '../features/booking/HoldProvider';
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
          <HoldProvider>
            <AuthSheetProvider>
              <div className="flex min-h-dvh flex-col">
                <Header />
                <main id="main" tabIndex={-1} className="flex-1 outline-none">
                  <Suspense fallback={<PageLoading />}>
                    <Outlet />
                  </Suspense>
                </main>
                <Footer />
              </div>
              <Assistant />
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
            </AuthSheetProvider>
          </HoldProvider>
        </ToastProvider>
      </TooltipProvider>
    </Direction.Provider>
  );
}

/** While a page's code loads: nothing for 300 ms, then a spinner (most loads are faster). */
function PageLoading() {
  return (
    <div className="grid min-h-[50vh] place-items-center text-muted">
      <span className="animate-[fade-in_200ms_300ms_both]">
        <Spinner size={28} />
      </span>
    </div>
  );
}

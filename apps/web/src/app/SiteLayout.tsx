import { Suspense } from 'react';
import { Outlet } from 'react-router';

import { Assistant } from '../features/assistant/Assistant';
import { AuthSheetProvider } from '../features/auth/AuthSheetProvider';
import { HoldProvider } from '../features/booking/HoldProvider';
import { Footer } from './Footer';
import { Header } from './Header';
import { PageLoading } from './PageLoading';

/** The customer site: header, page, footer and the assistant, with seat holds and the sign-in sheet. */
export function SiteLayout() {
  return (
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
      </AuthSheetProvider>
    </HoldProvider>
  );
}

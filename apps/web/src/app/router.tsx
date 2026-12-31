import { createBrowserRouter, type RouteObject } from 'react-router';

import type { AdminPageName } from '../features/admin/routes';

import { LanguageLayout } from './LanguageLayout';
import { NotFoundPage } from './NotFoundPage';
import {
  AccountPage,
  AdminLayout,
  AdminRoute,
  CheckoutPage,
  CinemaPage,
  CinemasPage,
  ConfirmationPage,
  FilmPage,
  FilmsPage,
  ForgotPage,
  HomePage,
  RegisterPage,
  ResetPage,
  ScannerPage,
  SeatsPage,
  SignInPage,
  TicketPage,
  TicketsPage,
  VerifyPage,
  WatchlistPage,
} from './pages';
import { RedirectToLanguage } from './RedirectToLanguage';
import { SiteLayout } from './SiteLayout';

const admin = (path: string | undefined, page: AdminPageName): RouteObject =>
  path === undefined
    ? { index: true, element: <AdminRoute page={page} /> }
    : { path, element: <AdminRoute page={page} /> };

/** Routes of docs/02 §8.1: the customer site, the back office and the ticket scanner. */
export const routes: RouteObject[] = [
  { path: '/', element: <RedirectToLanguage /> },
  {
    path: '/:lang',
    element: <LanguageLayout />,
    children: [
      {
        element: <SiteLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'films', element: <FilmsPage /> },
          { path: 'films/:slug', element: <FilmPage /> },
          { path: 'cinemas', element: <CinemasPage /> },
          { path: 'cinemas/:slug', element: <CinemaPage /> },
          { path: 'showtimes/:id/seats', element: <SeatsPage /> },
          { path: 'checkout/:checkoutId', element: <CheckoutPage /> },
          { path: 'bookings', element: <TicketsPage /> },
          { path: 'watchlist', element: <WatchlistPage /> },
          { path: 'account', element: <AccountPage /> },
          { path: 'bookings/:bookingId', element: <TicketPage /> },
          { path: 'bookings/:bookingId/confirmed', element: <ConfirmationPage /> },
          { path: 'auth/signin', element: <SignInPage /> },
          { path: 'auth/register', element: <RegisterPage /> },
          { path: 'auth/forgot', element: <ForgotPage /> },
          { path: 'auth/reset', element: <ResetPage /> },
          { path: 'auth/verify', element: <VerifyPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      {
        path: 'admin',
        element: <AdminLayout />,
        children: [
          admin(undefined, 'dashboard'),
          admin('reports', 'reports'),
          admin('showtimes', 'showtimes'),
          admin('showtimes/:showtimeId', 'showtime'),
          admin('films', 'films'),
          admin('films/new', 'newFilm'),
          admin('films/import', 'tmdb'),
          admin('films/:filmId', 'film'),
          admin('cinemas', 'cinemas'),
          admin('cinemas/:cinemaId', 'cinema'),
          admin('screens/:screenId/layout', 'layout'),
          admin('bookings', 'bookings'),
          admin('feedback', 'feedback'),
          admin('staff', 'staff'),
          admin('audit', 'audit'),
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      { path: 'staff/scan', element: <ScannerPage /> },
    ],
  },
];

export function createRouter() {
  return createBrowserRouter(routes);
}

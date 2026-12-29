import { createBrowserRouter, type RouteObject } from 'react-router';

import { LanguageLayout } from './LanguageLayout';
import { NotFoundPage } from './NotFoundPage';
import {
  AccountPage,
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
  SeatsPage,
  SignInPage,
  TicketPage,
  TicketsPage,
  VerifyPage,
  WatchlistPage,
} from './pages';
import { RedirectToLanguage } from './RedirectToLanguage';

/** Routes of docs/02 §8.1. Each frontend phase adds its pages under `/:lang`. */
export const routes: RouteObject[] = [
  { path: '/', element: <RedirectToLanguage /> },
  {
    path: '/:lang',
    element: <LanguageLayout />,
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
];

export function createRouter() {
  return createBrowserRouter(routes);
}

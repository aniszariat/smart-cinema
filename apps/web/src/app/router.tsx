import { createBrowserRouter, type RouteObject } from 'react-router';

import { LanguageLayout } from './LanguageLayout';
import { NotFoundPage } from './NotFoundPage';
import {
  CheckoutPage,
  CinemaPage,
  CinemasPage,
  FilmPage,
  FilmsPage,
  HomePage,
  SeatsPage,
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
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export function createRouter() {
  return createBrowserRouter(routes);
}

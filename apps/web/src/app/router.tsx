import { createBrowserRouter, type RouteObject } from 'react-router';

import { HomePage } from '../features/browse/HomePage';
import { LanguageLayout } from './LanguageLayout';
import { NotFoundPage } from './NotFoundPage';
import { RedirectToLanguage } from './RedirectToLanguage';

/** Routes of docs/02 §8.1. Each frontend phase adds its pages under `/:lang`. */
export const routes: RouteObject[] = [
  { path: '/', element: <RedirectToLanguage /> },
  {
    path: '/:lang',
    element: <LanguageLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export function createRouter() {
  return createBrowserRouter(routes);
}

import { lazy } from 'react';

// Each page is its own chunk, loaded on first visit (the layout shows while it loads).
export const HomePage = lazy(() =>
  import('../features/browse/HomePage').then((m) => ({ default: m.HomePage })),
);
export const FilmsPage = lazy(() =>
  import('../features/browse/FilmsPage').then((m) => ({ default: m.FilmsPage })),
);
export const FilmPage = lazy(() =>
  import('../features/browse/FilmPage').then((m) => ({ default: m.FilmPage })),
);
export const CinemasPage = lazy(() =>
  import('../features/browse/CinemasPage').then((m) => ({ default: m.CinemasPage })),
);
export const SeatsPage = lazy(() =>
  import('../features/booking/SeatsPage').then((module) => ({ default: module.SeatsPage })),
);
export const CheckoutPage = lazy(() =>
  import('../features/checkout/CheckoutPage').then((module) => ({ default: module.CheckoutPage })),
);
export const CinemaPage = lazy(() =>
  import('../features/browse/CinemaPage').then((m) => ({ default: m.CinemaPage })),
);

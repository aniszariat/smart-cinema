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
const auth = () => import('../features/auth/AuthPages');
export const SignInPage = lazy(() => auth().then((m) => ({ default: m.SignInPage })));
export const RegisterPage = lazy(() => auth().then((m) => ({ default: m.RegisterPage })));
export const ForgotPage = lazy(() => auth().then((m) => ({ default: m.ForgotPage })));
export const ResetPage = lazy(() => auth().then((m) => ({ default: m.ResetPage })));
export const VerifyPage = lazy(() => auth().then((m) => ({ default: m.VerifyPage })));
export const ConfirmationPage = lazy(() =>
  import('../features/tickets/ConfirmationPage').then((m) => ({ default: m.ConfirmationPage })),
);
export const WatchlistPage = lazy(() =>
  import('../features/engagement/WatchlistPage').then((m) => ({ default: m.WatchlistPage })),
);
export const AccountPage = lazy(() =>
  import('../features/account/AccountPage').then((m) => ({ default: m.AccountPage })),
);
export const TicketsPage = lazy(() =>
  import('../features/tickets/TicketsPage').then((m) => ({ default: m.TicketsPage })),
);
export const TicketPage = lazy(() =>
  import('../features/tickets/TicketPage').then((m) => ({ default: m.TicketPage })),
);
export const CinemaPage = lazy(() =>
  import('../features/browse/CinemaPage').then((m) => ({ default: m.CinemaPage })),
);

// The back office: its frame and its pages are their own chunks (docs/02 §8.2).
export const AdminLayout = lazy(() =>
  import('../features/admin/AdminLayout').then((m) => ({ default: m.AdminLayout })),
);
export const AdminRoute = lazy(() =>
  import('../features/admin/routes').then((m) => ({ default: m.AdminRoute })),
);
// The ticket scanner, for door staff phones: its own chunk, without the back office.
export const ScannerPage = lazy(() =>
  import('../features/scanner/ScannerPage').then((m) => ({ default: m.ScannerPage })),
);

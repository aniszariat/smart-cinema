import { lazy } from 'react';

// Each back-office page is its own chunk, loaded on first visit (the shell shows meanwhile).
export const DashboardPage = lazy(() =>
  import('./dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
export const ReportsPage = lazy(() =>
  import('./reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
export const CinemasPage = lazy(() =>
  import('./cinemas/CinemasPage').then((m) => ({ default: m.CinemasPage })),
);
export const CinemaPage = lazy(() =>
  import('./cinemas/CinemaPage').then((m) => ({ default: m.CinemaPage })),
);
export const LayoutEditorPage = lazy(() =>
  import('./cinemas/layout/LayoutEditorPage').then((m) => ({ default: m.LayoutEditorPage })),
);
export const FilmsPage = lazy(() =>
  import('./films/FilmsPage').then((m) => ({ default: m.FilmsPage })),
);
export const FilmPage = lazy(() =>
  import('./films/FilmEditPage').then((m) => ({ default: m.FilmPage })),
);
export const NewFilmPage = lazy(() =>
  import('./films/FilmEditPage').then((m) => ({ default: m.NewFilmPage })),
);
export const TmdbImportPage = lazy(() =>
  import('./films/TmdbImportPage').then((m) => ({ default: m.TmdbImportPage })),
);
export const PlannerPage = lazy(() =>
  import('./showtimes/PlannerPage').then((m) => ({ default: m.PlannerPage })),
);
export const ShowtimePage = lazy(() =>
  import('./showtimes/ShowtimePage').then((m) => ({ default: m.ShowtimePage })),
);
export const BookingsPage = lazy(() =>
  import('./bookings/BookingsPage').then((m) => ({ default: m.BookingsPage })),
);
export const FeedbackPage = lazy(() =>
  import('./feedback/FeedbackPage').then((m) => ({ default: m.FeedbackPage })),
);
export const StaffPage = lazy(() =>
  import('./staff/StaffPage').then((m) => ({ default: m.StaffPage })),
);
export const AuditPage = lazy(() =>
  import('./audit/AuditPage').then((m) => ({ default: m.AuditPage })),
);

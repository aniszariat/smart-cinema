import type { ComponentType } from 'react';

import { SectionGuard } from './AdminLayout';
import type { AdminSection } from './navigation';
import {
  AuditPage,
  BookingsPage,
  CinemaPage,
  CinemasPage,
  DashboardPage,
  FeedbackPage,
  FilmPage,
  FilmsPage,
  LayoutEditorPage,
  NewFilmPage,
  PlannerPage,
  ReportsPage,
  ShowtimePage,
  StaffPage,
  TmdbImportPage,
} from './pages';

/** The back office's pages, by route (docs/02 §8.1). */
export type AdminPageName =
  | 'dashboard'
  | 'reports'
  | 'showtimes'
  | 'showtime'
  | 'films'
  | 'film'
  | 'newFilm'
  | 'tmdb'
  | 'cinemas'
  | 'cinema'
  | 'layout'
  | 'bookings'
  | 'feedback'
  | 'staff'
  | 'audit';

const PAGES: Record<AdminPageName, { section: AdminSection; Component: ComponentType }> = {
  dashboard: { section: 'dashboard', Component: DashboardPage },
  reports: { section: 'reports', Component: ReportsPage },
  showtimes: { section: 'showtimes', Component: PlannerPage },
  showtime: { section: 'showtimes', Component: ShowtimePage },
  films: { section: 'films', Component: FilmsPage },
  film: { section: 'films', Component: FilmPage },
  newFilm: { section: 'films', Component: NewFilmPage },
  tmdb: { section: 'films', Component: TmdbImportPage },
  cinemas: { section: 'cinemas', Component: CinemasPage },
  cinema: { section: 'screens', Component: CinemaPage },
  layout: { section: 'screens', Component: LayoutEditorPage },
  bookings: { section: 'bookings', Component: BookingsPage },
  feedback: { section: 'feedback', Component: FeedbackPage },
  staff: { section: 'staff', Component: StaffPage },
  audit: { section: 'audit', Component: AuditPage },
};

/** One back-office route: the role check, then the page. */
export function AdminRoute({ page }: { page: AdminPageName }) {
  const { section, Component } = PAGES[page];
  return (
    <SectionGuard section={section}>
      <Component />
    </SectionGuard>
  );
}

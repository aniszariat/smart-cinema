import type { ComponentType } from 'react';

import { SectionGuard } from './AdminLayout';
import type { AdminSection } from './navigation';
import { CinemaPage, CinemasPage, DashboardPage, LayoutEditorPage, ReportsPage } from './pages';
import { SectionPage } from './SectionPage';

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

/** A section whose screens come later in F3 shows its heading. */
const heading = (title: string): ComponentType =>
  function Heading() {
    return <SectionPage title={title} />;
  };

const PAGES: Record<AdminPageName, { section: AdminSection; Component: ComponentType }> = {
  dashboard: { section: 'dashboard', Component: DashboardPage },
  reports: { section: 'reports', Component: ReportsPage },
  showtimes: { section: 'showtimes', Component: heading('nav.showtimes') },
  showtime: { section: 'showtimes', Component: heading('nav.showtimes') },
  films: { section: 'films', Component: heading('nav.films') },
  film: { section: 'films', Component: heading('nav.films') },
  newFilm: { section: 'films', Component: heading('nav.films') },
  tmdb: { section: 'films', Component: heading('nav.films') },
  cinemas: { section: 'cinemas', Component: CinemasPage },
  cinema: { section: 'screens', Component: CinemaPage },
  layout: { section: 'screens', Component: LayoutEditorPage },
  bookings: { section: 'bookings', Component: heading('nav.bookings') },
  feedback: { section: 'feedback', Component: heading('nav.feedback') },
  staff: { section: 'staff', Component: heading('nav.staff') },
  audit: { section: 'audit', Component: heading('nav.audit') },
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

/**
 * The back office's menu by role (docs/01 §3, the approved D3 sidebar) and which pages each role
 * may open. Hiding a page is only for clarity: the API refuses what a role can't do.
 */
import type { IconName } from '../../components/Icon';
import type { BackOfficeRole } from './scope';

export type AdminSection =
  | 'dashboard'
  | 'reports'
  | 'showtimes'
  | 'films'
  | 'cinemas'
  | 'screens'
  | 'bookings'
  | 'feedback'
  | 'staff'
  | 'audit';

export interface NavItem {
  section: AdminSection;
  /** Key in the `admin` namespace. */
  label: string;
  icon: IconName;
  /** Path under `/:lang/admin`. */
  path: string;
  /** The dashboard is active only on its own address. */
  end?: boolean;
  /** Paths that also mark the item active, such as a cinema's layout editor. */
  alsoActive?: readonly string[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

const dashboard: NavItem = {
  section: 'dashboard',
  label: 'nav.dashboard',
  icon: 'dashboard',
  path: '',
  end: true,
};
const reports: NavItem = {
  section: 'reports',
  label: 'nav.reports',
  icon: 'chart',
  path: 'reports',
};
const showtimes: NavItem = {
  section: 'showtimes',
  label: 'nav.showtimes',
  icon: 'calendar',
  path: 'showtimes',
};
const bookings: NavItem = {
  section: 'bookings',
  label: 'nav.bookings',
  icon: 'ticket',
  path: 'bookings',
};
const feedback: NavItem = {
  section: 'feedback',
  label: 'nav.feedback',
  icon: 'feedback',
  path: 'feedback',
};

export function navGroups(role: BackOfficeRole, ownCinemaId: string | null): NavGroup[] {
  if (role === 'cinema_manager') {
    return [
      { label: 'nav.overview', items: [dashboard, reports] },
      {
        label: 'nav.programme',
        items: [
          showtimes,
          {
            section: 'screens',
            label: 'nav.screens',
            icon: 'screen',
            path: ownCinemaId ? `cinemas/${ownCinemaId}` : 'cinemas',
            alsoActive: ['screens'],
          },
        ],
      },
      { label: 'nav.customers', items: [bookings, feedback] },
      {
        label: 'nav.team',
        items: [{ section: 'staff', label: 'nav.doorStaff', icon: 'users', path: 'staff' }],
      },
    ];
  }
  return [
    { label: 'nav.overview', items: [dashboard, reports] },
    {
      label: 'nav.programme',
      items: [
        showtimes,
        { section: 'films', label: 'nav.films', icon: 'film', path: 'films' },
        {
          section: 'cinemas',
          label: 'nav.cinemas',
          icon: 'building',
          path: 'cinemas',
          alsoActive: ['screens'],
        },
      ],
    },
    { label: 'nav.customers', items: [bookings, feedback] },
    {
      label: 'nav.administration',
      items: [
        { section: 'staff', label: 'nav.staff', icon: 'users', path: 'staff' },
        { section: 'audit', label: 'nav.audit', icon: 'history', path: 'audit' },
      ],
    },
  ];
}

/** Pages only super admins open: the catalogue of films, every cinema, and the audit log. */
const SUPER_ADMIN_ONLY = new Set<AdminSection>(['films', 'cinemas', 'audit']);

export function canOpen(role: BackOfficeRole, section: AdminSection): boolean {
  return role === 'super_admin' || !SUPER_ADMIN_ONLY.has(section);
}

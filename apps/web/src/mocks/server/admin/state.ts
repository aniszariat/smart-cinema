/**
 * What the back-office mock keeps between visits, saved in the browser's storage like the customers
 * (customers.ts): the changes made to the demo catalogue (cinemas, screens and layouts, prices,
 * films, showtimes, blocked seats) and the audit log. On start, the changes are applied again to
 * the demo catalogue. Staff accounts, bookings, check-ins and feedback handling live with the
 * customers.
 */
import type { DemoPrice } from '@smart-cinema/demo-data';
import type {
  AuditAction,
  AuditEntityType,
  AuditValue,
  CinemaInput,
  FilmFormat,
  FilmInput,
  FilmSource,
  LayoutSeat,
  UserRole,
} from '@smart-cinema/shared';

import type { KeyValueStore } from '../MockServer';

export const ADMIN_KEY = 'sc-mock-admin';
const STATE_VERSION = 1;

export interface StoredCinema extends CinemaInput {
  id: string;
  slug: string;
  /** Made in the back office (not a demo cinema). */
  created: boolean;
}

export interface StoredScreen {
  id: string;
  cinemaId: string;
  name: string;
  formats: FilmFormat[];
  isActive: boolean;
  created: boolean;
}

export interface StoredLayout {
  screenId: string;
  version: number;
  rows: number;
  columns: number;
  seats: LayoutSeat[];
  savedAt: string;
  savedBy: string;
}

export interface StoredFilm {
  id: string;
  slug: string;
  input: FilmInput;
  source: FilmSource;
  tmdbId: number | null;
  importedAt: string | null;
  created: boolean;
}

export interface StoredShowtime {
  id: string;
  filmId: string;
  screenId: string;
  layoutVersion: number;
  startsAt: string;
  format: FilmFormat;
  audioLanguage: string;
  subtitleLanguage: string | null;
}

export interface StoredAudit {
  id: number;
  createdAt: string;
  actor: { id: string; name: string; role: UserRole };
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  cinema: { id: string; name: string } | null;
  subject: string;
  details: Record<string, AuditValue>;
  changes: { field: string; before: AuditValue; after: AuditValue }[];
}

export interface AdminState {
  version: number;
  cinemas: Record<string, StoredCinema>;
  prices: Record<string, DemoPrice[]>;
  screens: Record<string, StoredScreen>;
  layouts: StoredLayout[];
  films: Record<string, StoredFilm>;
  showtimes: StoredShowtime[];
  cancelled: Record<string, { at: string; by: string; refunded: number }>;
  /** The seats the cinema blocked, by showtime: the full set, in place of the seeded ones. */
  blocked: Record<string, string[]>;
  audit: StoredAudit[];
}

export function emptyAdminState(): AdminState {
  return {
    version: STATE_VERSION,
    cinemas: {},
    prices: {},
    screens: {},
    layouts: [],
    films: {},
    showtimes: [],
    cancelled: {},
    blocked: {},
    audit: [],
  };
}

/** Reads the saved state; anything unreadable or from an older version starts over. */
export function loadAdminState(storage: KeyValueStore): AdminState | null {
  try {
    const saved = JSON.parse(storage.getItem(ADMIN_KEY) ?? 'null') as AdminState | null;
    if (saved?.version !== STATE_VERSION || !Array.isArray(saved.audit)) return null;
    return saved;
  } catch {
    return null;
  }
}

export function saveAdminState(storage: KeyValueStore, state: AdminState): void {
  storage.setItem(ADMIN_KEY, JSON.stringify(state));
}

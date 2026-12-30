/**
 * Demo customers (docs/01 §8): accounts with history, so My tickets, ratings, feedback and
 * recommendations have something to show from the first visit. The mock API creates them in the
 * frontend phases and the database seed in phase B1. Days are relative to the day the data is used.
 *
 * The demo password is public on purpose: these accounts exist only in development and demo
 * databases, never in production.
 */
import type { CancelReason, FeedbackReason, FilmFormat, Locale } from '@smart-cinema/shared';

/** The password of every demo customer. */
export const DEMO_CUSTOMER_PASSWORD = 'popcorn-night';

export interface DemoBooking {
  /** Stable key for the booking's ids and reference. */
  key: string;
  film: string;
  cinema: string;
  /** The screen, for a booking of a past showtime of the demo programme. */
  screen?: string;
  format: FilmFormat;
  /**
   * When it plays: `{ day, time }` days from today at a local time (HH:MM, Africa/Tunis), or
   * `'soon'` for the next showtime that starts within 3 hours (cancellation already closed).
   * Upcoming bookings use a real planned showtime from that day and time on.
   */
  when: { day: number; time: string } | 'soon';
  standardSeats: number;
  coupleSeats?: number;
  /** Cancelled, by whom, and how many days from today. */
  cancelled?: { by: CancelReason; day: number };
  /** Checked in at the door (past bookings). */
  checkedIn?: boolean;
  feedback?: {
    score: number;
    reasons: readonly FeedbackReason[];
    comment?: string;
    /** How the cinema handled it (screening_feedback.status and manager_note); new when missing. */
    handled?: { status: 'acknowledged' | 'resolved'; note?: string };
  };
}

export interface DemoCustomer {
  key: string;
  firstName: string;
  lastName: string;
  email: string;
  language: Locale;
  emailVerified: boolean;
  /** Genre slugs. */
  favouriteGenres: readonly string[];
  /** Film slugs, newest first. */
  watchlist: readonly string[];
  ratings: readonly { film: string; stars: number; review?: string }[];
  bookings: readonly DemoBooking[];
}

export const DEMO_CUSTOMERS: readonly DemoCustomer[] = [
  {
    key: 'yasmine',
    firstName: 'Yasmine',
    lastName: 'Trabelsi',
    email: 'yasmine.trabelsi@example.com',
    language: 'fr',
    emailVerified: true,
    favouriteGenres: ['sci-fi', 'thriller'],
    watchlist: ['interstellar-2014', 'the-godfather-1972'],
    ratings: [
      { film: 'inception-2010', stars: 5, review: 'Still the best dream heist ever filmed.' },
      { film: 'barbie-2023', stars: 3 },
    ],
    bookings: [
      {
        key: 'dune-imax',
        film: 'dune-part-two-2024',
        cinema: 'pathe-tunis-city',
        format: 'IMAX',
        when: { day: 2, time: '19:00' },
        standardSeats: 2,
      },
      {
        key: 'soon',
        film: 'inside-out-2-2024',
        cinema: 'cine-jamil',
        format: '2D',
        when: 'soon',
        standardSeats: 3,
      },
      {
        key: 'knives-out',
        film: 'knives-out-2019',
        cinema: 'le-colisee',
        format: '2D',
        when: { day: 3, time: '18:00' },
        standardSeats: 2,
        cancelled: { by: 'customer', day: -1 },
      },
      {
        key: 'oppenheimer',
        film: 'oppenheimer-2023',
        cinema: 'pathe-azur-city',
        format: '2D',
        when: { day: -2, time: '20:30' },
        standardSeats: 2,
        checkedIn: true,
      },
      {
        key: 'top-gun',
        film: 'top-gun-maverick-2022',
        cinema: 'pathe-sousse',
        format: '4DX',
        when: { day: -4, time: '21:00' },
        standardSeats: 2,
        cancelled: { by: 'showtime_cancelled', day: -5 },
      },
      {
        key: 'inception',
        film: 'inception-2010',
        cinema: 'pathe-azur-city',
        format: 'IMAX',
        when: { day: -6, time: '19:15' },
        standardSeats: 1,
        checkedIn: true,
        feedback: { score: 5, reasons: [] },
      },
      {
        key: 'barbie',
        film: 'barbie-2023',
        cinema: 'pathe-tunis-city',
        format: '2D',
        when: { day: -12, time: '17:45' },
        standardSeats: 0,
        coupleSeats: 1,
        checkedIn: true,
      },
    ],
  },
  {
    key: 'karim',
    firstName: 'Karim',
    lastName: 'Mansour',
    email: 'karim.mansour@example.com',
    language: 'fr',
    emailVerified: false,
    favouriteGenres: [],
    watchlist: [],
    ratings: [],
    bookings: [],
  },
];

/**
 * Demo data defined once (docs/07, "How frontend-first works"): the mock API uses it in the frontend
 * phases, and the database seed uses the same data in phase B1.
 */
export * from './types';
export { GENRES } from './genres';
export { CITIES } from './cities';
export { CINEMAS } from './cinemas';
export { FILMS, FEATURED_FILM_SLUG } from './films';
export { LAYOUTS, LAYOUT_SPECS, buildLayout } from './layouts';
export { generateShowtimes, suitsFormat, type GenerateShowtimesOptions } from './showtimes';
export { createRandom, deterministicUuid, hashString } from './random';
export { addDays, tunisLocalToUtc, tunisToday } from './time';
export { backdropSvg, posterSvg, wrapTitle } from './artwork';
export {
  DEMO_CUSTOMER_PASSWORD,
  DEMO_CUSTOMERS,
  type DemoBooking,
  type DemoCustomer,
} from './customers';
export { DEMO_STAFF, DEMO_STAFF_PASSWORD, type DemoStaff, type DemoStaffRole } from './staff';
export { demoRegulars, HISTORY_DAYS } from './regulars';

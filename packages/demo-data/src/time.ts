/** Date helpers for Africa/Tunis: showtimes are planned in local time and stored in UTC (docs/02 §4.5). */

// They live in the shared package, which the web app and the API use too.
export { addDays, tunisLocalToUtc, tunisToday } from '@smart-cinema/shared';

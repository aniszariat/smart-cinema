/**
 * Endpoint definitions, one file per area of docs/02 §6. Each frontend phase adds the contract for its
 * own endpoints before its screens: catalogue, checkouts, recommendations and assistant in F1; auth,
 * bookings and engagement in F2; admin and check-in in F3.
 */
export * from './system';
export * from './catalogue';
export * from './recommendations';
export * from './checkouts';
export * from './assistant';
export * from './auth';

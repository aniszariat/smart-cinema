import { lazy } from 'react';

// Each back-office page is its own chunk, loaded on first visit (the shell shows meanwhile).
export const DashboardPage = lazy(() =>
  import('./dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
export const ReportsPage = lazy(() =>
  import('./reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);

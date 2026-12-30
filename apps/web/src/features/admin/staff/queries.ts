import { getStaff, type Locale } from '@smart-cinema/shared';
import { queryOptions, type QueryClient } from '@tanstack/react-query';

import { apiRequest } from '../../../lib/api';
import { adminKey } from '../queries';

/** The staff the user manages in the chosen cinema (every cinema for a super admin's "All"). */
export function staffQuery(language: Locale, cinemaId: string | undefined) {
  return queryOptions({
    queryKey: adminKey('staff', cinemaId ?? 'all'),
    queryFn: ({ signal }) =>
      apiRequest(getStaff, { query: cinemaId ? { cinemaId } : {}, language, signal }),
  });
}

/** After an invitation or a change: every staff list, and the audit log that records it. */
export function refreshStaff(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: adminKey('staff') }),
    queryClient.invalidateQueries({ queryKey: adminKey('audit') }),
  ]).then(() => undefined);
}

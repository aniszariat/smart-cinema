import { getAdminFeedback, type AdminFeedbackQuery, type Locale } from '@smart-cinema/shared';
import { infiniteQueryOptions, type QueryClient } from '@tanstack/react-query';

import { apiRequest } from '../../../lib/api';
import { adminKey } from '../queries';

/** Reviews a page holds; "Load more" asks for the next. */
export const FEEDBACK_PAGE_SIZE = 20;

export type FeedbackFilters = Omit<AdminFeedbackQuery, 'page' | 'pageSize'>;

/** The inbox for the filters, newest first, a page at a time, with the count of each status. */
export function feedbackInboxQuery(language: Locale, filters: FeedbackFilters) {
  return infiniteQueryOptions({
    queryKey: adminKey('feedback', 'inbox', language, filters),
    queryFn: ({ pageParam, signal }) =>
      apiRequest(getAdminFeedback, {
        query: { ...filters, page: pageParam, pageSize: FEEDBACK_PAGE_SIZE },
        language,
        signal,
      }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });
}

/**
 * After a review's status or note changes: the inbox and its counts, the menu's badge, the
 * dashboard's latest reviews and the audit log.
 */
export function refreshFeedback(queryClient: QueryClient): Promise<void> {
  return Promise.all(
    ['feedback', 'dashboard', 'audit'].map((part) =>
      queryClient.invalidateQueries({ queryKey: adminKey(part) }),
    ),
  ).then(() => undefined);
}

import { getAuditLog, type AuditQuery, type Locale } from '@smart-cinema/shared';
import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '../../../lib/api';
import { adminKey } from '../queries';

/** One page of the audit log, newest first, with everyone who has an entry. */
export function auditLogQuery(language: Locale, query: AuditQuery) {
  return queryOptions({
    queryKey: adminKey('audit', language, query),
    queryFn: ({ signal }) => apiRequest(getAuditLog, { query, language, signal }),
  });
}

import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { cx } from '../../../components/cx';
import { Skeleton } from '../../../components/Skeleton';
import { QueryError } from '../../browse/QueryError';

/**
 * A panel's content from a query, inside the panel's frame: placeholder lines while it loads, the
 * error with "Try again", a sentence when there is nothing to show, then the content. While new
 * filters load, the previous content stays, marked busy.
 */
export function Loaded<T>({
  query,
  isEmpty,
  empty,
  flush = false,
  children,
}: {
  query: UseQueryResult<T>;
  isEmpty?: (data: T) => boolean;
  /** Said when `isEmpty`, such as "No showtimes in this period." */
  empty?: string;
  /** The panel's content runs to its edges (a table): messages get the panel's padding. */
  flush?: boolean;
  children: (data: T) => ReactNode;
}) {
  const padded = flush && 'px-5 pb-6 sm:px-6';
  if (query.isError) {
    return (
      <div className={cx(padded)}>
        <QueryError onRetry={() => void query.refetch()} />
      </div>
    );
  }
  if (query.data === undefined) {
    return (
      <div className={cx('grid gap-3', padded)}>
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-11/12" />
        <Skeleton className="h-5 w-4/5" />
      </div>
    );
  }
  if (isEmpty?.(query.data)) {
    return <p className={cx('text-muted', padded)}>{empty}</p>;
  }
  return <div aria-busy={query.isPlaceholderData || undefined}>{children(query.data)}</div>;
}

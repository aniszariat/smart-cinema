import type { ReactNode } from 'react';

import { useDocumentTitle } from '../../../app/documentTitle';
import { cx } from '../../../components/cx';

/**
 * A back-office page (the approved D3 layout): a heading with a line of context under it, the page's
 * actions at the end, then the content, at most 1280 px wide.
 */
export function AdminPage({
  title,
  lead,
  actions,
  className,
  children,
}: {
  title: string;
  /** Context under the heading, such as "All cinemas · Wednesday 30 December 2026". */
  lead?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  useDocumentTitle(title);
  return (
    <div
      className={cx(
        'mx-auto grid w-full max-w-7xl content-start gap-6 px-4 pt-6 pb-12 sm:px-6 lg:px-8 lg:pt-8',
        className,
      )}
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-h1">{title}</h1>
          {lead && <p className="mt-1 text-small text-muted">{lead}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

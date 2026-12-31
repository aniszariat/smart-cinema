import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { useDocumentTitle } from '../../../app/documentTitle';
import { cx } from '../../../components/cx';
import { useAdminT } from '../i18n';

/**
 * A back-office page (the approved D3 layout): a heading with a line of context under it, the page's
 * actions at the end, then the content, at most 1280 px wide.
 */
export function AdminPage({
  title,
  lead,
  actions,
  breadcrumb,
  className,
  children,
}: {
  title: string;
  /** The pages above this one, such as Cinemas › Pathé Azur City; the page itself comes last. */
  breadcrumb?: readonly { label: string; to?: string }[];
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
        'mx-auto grid w-full max-w-7xl grid-cols-1 content-start gap-6 px-4 pt-6 pb-12 sm:px-6 lg:px-8 lg:pt-8',
        className,
      )}
    >
      {breadcrumb && <Breadcrumb items={breadcrumb} />}
      <header
        className={cx('flex flex-wrap items-end justify-between gap-4', breadcrumb && '-mt-3')}
      >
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

function Breadcrumb({ items }: { items: readonly { label: string; to?: string }[] }) {
  const { t } = useAdminT();
  return (
    <nav aria-label={t('breadcrumb')} className="text-small text-muted">
      <ol className="flex flex-wrap items-center gap-2">
        {items.map((item, index) => (
          <li key={item.label} className="flex items-center gap-2">
            {index > 0 && <span aria-hidden="true">/</span>}
            {index === items.length - 1 ? (
              <span aria-current="page" className="text-text">
                {item.label}
              </span>
            ) : item.to === undefined ? (
              <span>{item.label}</span>
            ) : (
              <Link
                to={item.to}
                className="hover:text-text hover:underline hover:underline-offset-4"
              >
                {item.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

import type { ReactNode } from 'react';

import { cx } from './cx';
import { Icon, type IconName } from './Icon';

/** Nothing to show: says why and offers the next step, inside the page's own frame. */
export function EmptyState({
  icon = 'search',
  title,
  children,
  action,
  className,
}: {
  icon?: IconName;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        'grid justify-items-center gap-2 rounded-card border border-border bg-surface px-6 py-12 text-center',
        className,
      )}
    >
      <span className="mb-1 grid size-12 place-items-center rounded-full bg-surface-raised text-muted">
        <Icon name={icon} />
      </span>
      <h2 className="font-body text-h3">{title}</h2>
      {children && <div className="max-w-[44ch] text-muted">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

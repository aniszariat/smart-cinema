import { useId, type ReactNode } from 'react';

import { cx } from '../../../components/cx';

/**
 * A titled card of the back office (the approved D3 panels): a heading, a short line saying what
 * the figures are, an optional action at the end, then the content.
 */
export function Panel({
  title,
  note,
  action,
  flush = false,
  className,
  children,
}: {
  title: string;
  note?: ReactNode;
  action?: ReactNode;
  /** Content running to the card's edges, such as a table. */
  flush?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cx('min-w-0 rounded-card border border-border bg-surface', className)}
    >
      <div
        className={cx(
          'flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2 px-5 pt-5 sm:px-6',
          flush ? 'pb-3' : 'pb-5',
        )}
      >
        <div className="min-w-0">
          <h2 id={id} className="font-heading text-h3 font-medium">
            {title}
          </h2>
          {note && <p className="mt-0.5 text-caption text-muted">{note}</p>}
        </div>
        {action}
      </div>
      <div className={flush ? undefined : 'px-5 pb-6 sm:px-6'}>{children}</div>
    </section>
  );
}

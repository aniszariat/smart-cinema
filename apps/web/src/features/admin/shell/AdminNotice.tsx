import { useEffect, useRef, type ReactNode } from 'react';

import { cardClass } from '../../../components/Card';
import { cx } from '../../../components/cx';
import { Icon, type IconName } from '../../../components/Icon';

/** A full-width message in place of a page: why it can't open, and where to go instead. */
export function AdminNotice({
  icon,
  title,
  children,
  action,
}: {
  icon: IconName;
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [title]);
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-14">
      <div className={cx(cardClass, 'grid justify-items-center gap-4 p-6 text-center sm:p-8')}>
        <span className="grid size-12 place-items-center rounded-full bg-surface-raised text-muted">
          <Icon name={icon} />
        </span>
        <h1 ref={heading} tabIndex={-1} className="text-h2 outline-none">
          {title}
        </h1>
        <p className="text-muted">{children}</p>
        {action}
      </div>
    </div>
  );
}

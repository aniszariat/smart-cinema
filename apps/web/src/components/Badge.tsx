import type { ReactNode } from 'react';

import { cx } from './cx';

type BadgeVariant = 'outline' | 'solid' | 'danger' | 'on-media';

const VARIANTS: Record<BadgeVariant, string> = {
  outline: 'border-border-strong',
  solid: 'border-surface-raised bg-surface-raised',
  danger: 'border-danger text-danger',
  'on-media': 'border-white/60 text-white',
};

/** Format, version and age rating labels: IMAX, VO, 12+; states such as "Cancelled". */
export function Badge({
  variant = 'outline',
  className,
  children,
  title,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
  /** The full meaning of an abbreviation ("Original version"). */
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cx(
        'inline-flex h-5.5 items-center rounded-md border px-1.75 align-middle text-caption leading-none font-medium whitespace-nowrap',
        VARIANTS[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

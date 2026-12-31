import type { ReactNode } from 'react';

import { cx } from '../../../components/cx';
import { Icon, type IconName } from '../../../components/Icon';

export type StateTone = 'success' | 'warning' | 'danger' | 'muted';

const TONES: Record<StateTone, string> = {
  success: 'border-success text-success',
  warning: 'border-warning text-warning',
  danger: 'border-danger text-danger',
  muted: 'border-border-strong text-muted',
};

/** A record's state, such as "Confirmed" or "Expired": an icon and a word, never colour alone. */
export function StateChip({
  tone,
  icon,
  className,
  children,
}: {
  tone: StateTone;
  icon: IconName;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        'inline-flex h-6 shrink-0 items-center gap-1 rounded-full border ps-1.5 pe-2.5 text-caption font-semibold whitespace-nowrap',
        TONES[tone],
        className,
      )}
    >
      <Icon name={icon} size={14} />
      {children}
    </span>
  );
}

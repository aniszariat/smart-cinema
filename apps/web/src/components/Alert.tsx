import type { ReactNode } from 'react';

import { cx } from './cx';
import { Icon, type IconName } from './Icon';

export type Tone = 'info' | 'success' | 'warning' | 'danger';

const TONES: Record<Tone, { icon: IconName; border: string; ink: string }> = {
  info: { icon: 'info', border: 'border-border-strong', ink: 'text-muted' },
  success: { icon: 'check', border: 'border-success', ink: 'text-success' },
  warning: { icon: 'clock', border: 'border-warning', ink: 'text-warning' },
  danger: { icon: 'alert', border: 'border-danger', ink: 'text-danger' },
};

/** An inline message inside the page. Always an icon and text, never colour alone. */
export function Alert({
  tone = 'info',
  title,
  children,
  action,
  role,
  className,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  /** `alert` for a message that appears after an action; none for one shown with the page. */
  role?: 'alert' | 'status';
  className?: string;
}) {
  const style = TONES[tone];
  return (
    <div
      role={role}
      className={cx(
        'flex items-start gap-3 rounded-card border bg-surface p-4',
        style.border,
        className,
      )}
    >
      <Icon name={style.icon} className={cx('mt-0.5', style.ink)} />
      <div className="grid flex-1 gap-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'text-muted' : undefined}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

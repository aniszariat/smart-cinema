import type { ComponentProps } from 'react';

import { cx } from './cx';
import { Icon, type IconName } from './Icon';
import { Tooltip } from './Tooltip';

type IconButtonVariant = 'plain' | 'bordered' | 'primary' | 'on-media';

const VARIANTS: Record<IconButtonVariant, string> = {
  plain: 'border-transparent text-text hover:bg-hover',
  bordered: 'border-border-strong text-text hover:bg-hover',
  primary: 'border-transparent bg-primary text-white hover:bg-primary-hover',
  'on-media': 'border-white/55 bg-black/35 text-white hover:bg-black/60',
};

interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  icon: IconName;
  /** Accessible name, also shown as the tooltip (docs/06 §8). */
  label: string;
  shortcut?: string;
  variant?: IconButtonVariant;
  size?: 'md' | 'lg';
  iconSize?: number;
}

/** A square button with only an icon: always named, always with a tooltip. */
export function IconButton({
  icon,
  label,
  shortcut,
  variant = 'plain',
  size = 'md',
  iconSize = 20,
  className,
  type,
  ...props
}: IconButtonProps) {
  return (
    <Tooltip content={label} shortcut={shortcut}>
      <button
        type={type ?? 'button'}
        aria-label={label}
        className={cx(
          'inline-grid shrink-0 cursor-pointer place-items-center rounded-control border p-0 transition-colors duration-120 ease-standard disabled:cursor-not-allowed disabled:opacity-50',
          size === 'md' ? 'size-11' : 'size-12',
          VARIANTS[variant],
          className,
        )}
        {...props}
      >
        <Icon name={icon} size={iconSize} />
      </button>
    </Tooltip>
  );
}

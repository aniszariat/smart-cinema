import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { cx } from './cx';
import { Icon } from './Icon';

const chipBase =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-full border text-start text-small font-medium leading-[1.2] transition-colors duration-120 ease-standard';

interface ChipProps extends Omit<ComponentProps<'button'>, 'aria-pressed'> {
  pressed?: boolean;
}

/** A filter chip that toggles on and off. */
export function Chip({ pressed = false, className, type, ...props }: ChipProps) {
  return (
    <button
      type={type ?? 'button'}
      aria-pressed={pressed}
      className={cx(
        chipBase,
        'min-h-10 px-3.5',
        pressed ? 'border-text bg-text text-bg' : 'border-border-strong text-text hover:bg-hover',
        className,
      )}
      {...props}
    />
  );
}

/** An active filter, removed with one click. */
export function RemovableChip({
  children,
  name,
  onRemove,
}: {
  children: ReactNode;
  /** What the filter is, for the button's accessible name ("Remove filter: IMAX"). */
  name: string;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-label={t('common.removeFilter', { name })}
      onClick={onRemove}
      className={cx(
        chipBase,
        'min-h-9 border-border bg-surface ps-3.5 pe-2 text-text hover:bg-hover',
      )}
    >
      <span aria-hidden="true">{children}</span>
      <Icon name="close" size={16} />
    </button>
  );
}

/** A chip that does something once, such as asking the assistant a suggested question. */
export function ActionChip({ className, type, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type={type ?? 'button'}
      className={cx(
        chipBase,
        'min-h-10 border-border-strong px-3.5 text-text hover:bg-hover',
        className,
      )}
      {...props}
    />
  );
}

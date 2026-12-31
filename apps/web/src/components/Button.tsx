import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

import { buttonClass, type ButtonSize, type ButtonVariant } from './buttonClass';
import { cx } from './cx';
import { Spinner } from './Spinner';

interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** Shows a spinner and blocks clicks while an action runs. */
  loading?: boolean;
  /** Renders the only child (a link, for example) with the button's look. */
  asChild?: boolean;
}

/** Buttons start with a verb (docs/06 §10). One primary button per screen. */
export function Button({
  variant,
  size,
  block,
  loading = false,
  asChild = false,
  className,
  children,
  disabled,
  type,
  ...props
}: ButtonProps) {
  const classes = cx(buttonClass({ variant, size, block }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type={type ?? 'button'}
      className={classes}
      disabled={disabled ?? loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

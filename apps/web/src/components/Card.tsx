import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

import { cx } from './cx';

export const cardClass = 'rounded-card border border-border bg-surface shadow-card';

/** A surface for grouped content. `asChild` gives a link or a section the card's look. */
export function Card({
  asChild = false,
  className,
  ...props
}: ComponentProps<'div'> & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : 'div';
  return <Component className={cx(cardClass, className)} {...props} />;
}

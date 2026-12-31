import { DropdownMenu } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';

import { cx } from './cx';
import { Icon } from './Icon';

/** A menu opened from a button, such as the language menu. */
export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;
export const MenuRadioGroup = DropdownMenu.RadioGroup;

export function MenuContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DropdownMenu.Content>) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align="end"
        sideOffset={6}
        collisionPadding={8}
        className={cx(
          'z-50 grid min-w-50 animate-fade-in data-[state=closed]:animate-none rounded-card border border-border bg-surface-raised p-1.5 text-text shadow-raised',
          className,
        )}
        {...props}
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

const itemClass =
  'flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-control px-3 text-[0.9375rem] leading-[1.2] font-medium outline-none select-none data-[highlighted]:bg-hover';

export function MenuSeparator({ className }: { className?: string }) {
  return <DropdownMenu.Separator className={cx('my-1.5 h-px bg-border', className)} />;
}

export function MenuItem({ className, ...props }: ComponentProps<typeof DropdownMenu.Item>) {
  return <DropdownMenu.Item className={cx(itemClass, className)} {...props} />;
}

/** A choice in a group of exclusive choices, with a check mark on the chosen one. */
export function MenuRadioItem({
  className,
  children,
  ...props
}: ComponentProps<typeof DropdownMenu.RadioItem> & { children: ReactNode }) {
  return (
    <DropdownMenu.RadioItem
      className={cx(itemClass, 'data-[state=checked]:font-semibold', className)}
      {...props}
    >
      {children}
      <DropdownMenu.ItemIndicator>
        <Icon name="check" className="text-link" />
      </DropdownMenu.ItemIndicator>
    </DropdownMenu.RadioItem>
  );
}

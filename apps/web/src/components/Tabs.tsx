import { Tabs as RadixTabs } from 'radix-ui';
import type { ComponentProps } from 'react';

import { cx } from './cx';

/** Tabs within a page, such as "Showtimes / About". Arrow keys move between tabs. */
export const Tabs = RadixTabs.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof RadixTabs.List>) {
  return (
    <RadixTabs.List
      className={cx(
        'my-6 flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none]',
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof RadixTabs.Trigger>) {
  return (
    <RadixTabs.Trigger
      className={cx(
        '-mb-px min-h-12 shrink-0 cursor-pointer border-b-2 border-transparent px-4 text-body leading-[1.2] font-medium text-muted hover:text-text data-[state=active]:border-brand data-[state=active]:text-text',
        className,
      )}
      {...props}
    />
  );
}

export const TabsContent = RadixTabs.Content;

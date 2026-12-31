import { ToggleGroup } from 'radix-ui';
import type { ReactNode } from 'react';

import { cx } from './cx';

interface SegmentedControlProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  items: readonly { value: T; label: ReactNode }[];
  /** Names the group for screen readers. */
  label: string;
  className?: string;
}

/** Two to four exclusive choices, such as "Now showing / Coming soon". One is always chosen. */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  items,
  label,
  className,
}: SegmentedControlProps<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next) onValueChange(next as T);
      }}
      aria-label={label}
      className={cx(
        'inline-flex gap-1 rounded-card border border-border bg-surface p-1',
        className,
      )}
    >
      {items.map((item) => (
        <ToggleGroup.Item
          key={item.value}
          value={item.value}
          className="min-h-10 cursor-pointer rounded-control px-4 text-[0.9375rem] leading-[1.2] font-medium text-muted transition-colors duration-120 ease-standard hover:text-text data-[state=on]:bg-surface-raised data-[state=on]:text-text data-[state=on]:inset-ring data-[state=on]:inset-ring-border-strong"
        >
          {item.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

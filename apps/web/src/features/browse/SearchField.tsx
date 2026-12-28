import { useEffect, useRef, type ComponentProps } from 'react';

import { TextField } from '../../components/Field';
import { Icon } from '../../components/Icon';

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** A search box with a magnifier. Pressing "/" anywhere on the page jumps to it. */
export function SearchField(
  props: Omit<ComponentProps<typeof TextField>, 'type' | 'start' | 'end'>,
) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target)) return;
      event.preventDefault();
      ref.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, []);
  return (
    <TextField
      {...props}
      ref={ref}
      type="search"
      autoComplete="off"
      start={<Icon name="search" />}
      end={
        <kbd
          aria-hidden="true"
          className="m-2.5 hidden h-6 min-w-6 place-items-center rounded-md border border-border-strong font-body text-caption text-muted sm:grid"
        >
          /
        </kbd>
      }
    />
  );
}

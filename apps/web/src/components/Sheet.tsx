import { Dialog as RadixDialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { cx } from './cx';
import { focusSelf, overlayClass } from './overlay';
import { IconButton } from './IconButton';

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Read by screen readers when the sheet opens; hidden when it only repeats the title. */
  description?: ReactNode;
  /** Drawn before the title, such as the assistant's mark. */
  icon?: ReactNode;
  /** Label of the close button (default "Close"). */
  closeLabel?: string;
  /** Sticky actions under the content, such as "Show 12 films". */
  footer?: ReactNode;
  /**
   * `sheet`: slides up from the bottom on phones, a side panel from 768 px.
   * `panel`: fills the phone screen, a narrower side panel from 768 px (the assistant).
   */
  variant?: 'sheet' | 'panel';
  /** The body manages its own scrolling and padding (the assistant's message log). */
  bare?: boolean;
  /** Where focus goes on closing; by default, back to the button that opened it. */
  onCloseAutoFocus?: (event: Event) => void;
  children: ReactNode;
}

/** Filters, sign-in, the phone menu and the assistant open in a sheet (docs/06 §8). */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  icon,
  closeLabel,
  footer,
  variant = 'sheet',
  bare = false,
  onCloseAutoFocus,
  children,
}: SheetProps) {
  const { t } = useTranslation();
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={overlayClass} />
        <RadixDialog.Content
          onOpenAutoFocus={focusSelf}
          onCloseAutoFocus={onCloseAutoFocus}
          className={cx(
            'fixed z-50 flex flex-col bg-surface-raised text-text shadow-raised outline-none data-[state=closed]:animate-none',
            'md:inset-y-0 md:end-0 md:start-auto md:max-h-none md:animate-panel-in md:data-[state=closed]:animate-none md:rounded-none md:border-s md:border-border',
            variant === 'sheet'
              ? 'inset-x-0 bottom-0 max-h-[92dvh] animate-sheet-up rounded-t-sheet md:w-[min(440px,100%)]'
              : 'inset-0 animate-sheet-up md:w-[min(420px,100%)]',
          )}
        >
          {variant === 'sheet' && (
            <span
              aria-hidden="true"
              className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border-strong md:hidden"
            />
          )}
          <div className="flex shrink-0 items-center gap-3 ps-6 pe-3 pt-3 pb-2">
            {icon}
            <RadixDialog.Title className="flex-1 font-body text-h3">{title}</RadixDialog.Title>
            <RadixDialog.Close asChild>
              <IconButton icon="close" label={closeLabel ?? t('common.close')} />
            </RadixDialog.Close>
          </div>
          <RadixDialog.Description className={description ? 'px-6 pb-2 text-muted' : 'sr-only'}>
            {description ?? title}
          </RadixDialog.Description>
          {bare ? (
            children
          ) : (
            <div className="grid min-h-0 flex-1 content-start gap-4 overflow-auto px-6 pb-6">
              {children}
            </div>
          )}
          {footer && (
            <div className="flex shrink-0 gap-3 border-t border-border bg-surface-raised px-6 py-4">
              {footer}
            </div>
          )}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

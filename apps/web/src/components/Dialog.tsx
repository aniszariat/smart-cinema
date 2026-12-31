import { AlertDialog, Dialog as RadixDialog } from 'radix-ui';
import type { ReactNode, SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from './Button';
import { cx } from './cx';
import { focusSelf, overlayClass } from './overlay';
import { Icon, type IconName } from './Icon';
import { IconButton } from './IconButton';

const dialogPanel =
  'fixed inset-x-4 top-1/2 z-50 mx-auto max-h-[calc(100dvh-2rem)] max-w-[460px] -translate-y-1/2 animate-rise-in data-[state=closed]:animate-none overflow-auto rounded-sheet border border-border bg-surface-raised p-6 text-text shadow-raised outline-none';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** A centred dialog with a close button, for content such as a trailer. */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: DialogProps) {
  const { t } = useTranslation();
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={overlayClass} />
        <RadixDialog.Content onOpenAutoFocus={focusSelf} className={cx(dialogPanel, className)}>
          <div className="mb-1 flex items-center gap-3">
            <RadixDialog.Title className="flex-1 font-body text-h3">{title}</RadixDialog.Title>
            <RadixDialog.Close asChild>
              <IconButton icon="close" label={t('common.close')} className="-me-3" />
            </RadixDialog.Close>
          </div>
          {description ? (
            <RadixDialog.Description className="text-muted">{description}</RadixDialog.Description>
          ) : (
            <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
          )}
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  icon?: IconName;
  tone?: 'warning' | 'neutral';
  /** The main action, such as "Release and continue". */
  confirmLabel: ReactNode;
  /** The main action destroys something, such as "Cancel booking": drawn as a danger button. */
  destructive?: boolean;
  onConfirm: () => void;
  /** The way out, such as "Keep my seats". Without it the dialog can only be confirmed. */
  cancelLabel?: ReactNode;
  onCancel?: () => void;
}

/**
 * A question the visitor must answer before going on (role "alertdialog"). Escape and the cancel
 * button do the same thing; a click outside does nothing.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  icon,
  tone = 'neutral',
  confirmLabel,
  destructive = false,
  onConfirm,
  cancelLabel,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlayClass} />
        <AlertDialog.Content
          className={dialogPanel}
          onEscapeKeyDown={(event) => {
            if (cancelLabel === undefined) event.preventDefault();
            else onCancel?.();
          }}
        >
          {icon && (
            <span
              className={cx(
                'mb-3 grid size-12 place-items-center rounded-full bg-hover',
                tone === 'warning' && 'text-warning',
              )}
            >
              <Icon name={icon} size={24} />
            </span>
          )}
          <AlertDialog.Title className="mb-1 font-body text-h3">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-muted">{description}</AlertDialog.Description>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            {cancelLabel !== undefined && (
              <AlertDialog.Cancel asChild>
                <Button variant="secondary" onClick={onCancel}>
                  {cancelLabel}
                </Button>
              </AlertDialog.Cancel>
            )}
            <AlertDialog.Action asChild>
              <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

interface ConfirmFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description: ReactNode;
  icon?: IconName;
  /** Fields between the question and the buttons, such as a password. */
  children: ReactNode;
  cancelLabel: ReactNode;
  confirmLabel: ReactNode;
  busy?: boolean;
  /** Called on submit; the dialog stays open until the caller closes it. */
  onSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
}

/**
 * A destructive question that needs an answer typed in, such as deleting the account with the
 * password (role "alertdialog"). The safe choice comes first and has the focus.
 */
export function ConfirmFormDialog({
  open,
  onOpenChange,
  title,
  description,
  icon,
  children,
  cancelLabel,
  confirmLabel,
  busy = false,
  onSubmit,
}: ConfirmFormDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlayClass} />
        <AlertDialog.Content className={dialogPanel}>
          {icon && (
            <span className="mb-3 grid size-12 place-items-center rounded-full bg-hover text-warning">
              <Icon name={icon} size={24} />
            </span>
          )}
          <AlertDialog.Title className="mb-1 font-body text-h3">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-muted">{description}</AlertDialog.Description>
          <form noValidate className="mt-4 grid gap-4" onSubmit={onSubmit}>
            {children}
            <div className="flex flex-wrap justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <Button variant="secondary">{cancelLabel}</Button>
              </AlertDialog.Cancel>
              <Button type="submit" variant="danger" loading={busy}>
                {confirmLabel}
              </Button>
            </div>
          </form>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

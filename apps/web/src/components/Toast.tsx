import { Toast as RadixToast } from 'radix-ui';
import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { cx } from './cx';
import { Icon, type IconName } from './Icon';
import { ToastContext, type ShowToast, type ToastTone } from './toastContext';

interface ToastMessage {
  id: number;
  tone: ToastTone;
  message: ReactNode;
  duration: number;
}

const ICONS: Record<ToastTone, { icon: IconName; ink: string }> = {
  info: { icon: 'info', ink: '' },
  success: { icon: 'check', ink: 'text-inverse-success' },
  warning: { icon: 'clock', ink: 'text-inverse-warning' },
  danger: { icon: 'alert', ink: 'text-inverse-danger' },
};

let nextId = 1;

/**
 * Short messages at the bottom of the screen: hold warnings, a seat someone else took. Screen
 * readers announce them; warnings and errors politely interrupt ("foreground"). Pages with a
 * bottom bar raise them with the `--toast-offset` CSS variable.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const show = useCallback<ShowToast>((message, options = {}) => {
    const toast: ToastMessage = {
      id: nextId++,
      tone: options.tone ?? 'info',
      message,
      duration: options.duration ?? 5000,
    };
    // At most 3 on screen: the oldest goes first.
    setToasts((current) => [...current.slice(-2), toast]);
  }, []);

  const remove = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  return (
    <ToastContext value={show}>
      <RadixToast.Provider swipeDirection="down" label={t('toast.announce')}>
        {children}
        {toasts.map((toast) => (
          <RadixToast.Root
            key={toast.id}
            type={toast.tone === 'warning' || toast.tone === 'danger' ? 'foreground' : 'background'}
            duration={toast.duration}
            onOpenChange={(open) => {
              if (!open) remove(toast.id);
            }}
            className="pointer-events-auto flex max-w-[460px] animate-rise-in items-start gap-2.5 rounded-card bg-text px-4 py-3 text-[0.9375rem] leading-[1.375rem] text-bg shadow-raised data-[swipe=end]:animate-fade-in data-[swipe=move]:translate-y-(--radix-toast-swipe-move-y)"
          >
            <Icon name={ICONS[toast.tone].icon} className={cx('mt-px', ICONS[toast.tone].ink)} />
            <RadixToast.Description>{toast.message}</RadixToast.Description>
          </RadixToast.Root>
        ))}
        <RadixToast.Viewport
          label={t('toast.region', { hotkey: 'F8' })}
          className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--toast-offset,0px)+1rem+env(safe-area-inset-bottom))] z-60 m-0 grid list-none justify-items-center gap-2 p-0 outline-none"
        />
      </RadixToast.Provider>
    </ToastContext>
  );
}

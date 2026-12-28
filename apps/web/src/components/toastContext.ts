import { createContext, use, type ReactNode } from 'react';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export type ShowToast = (
  message: ReactNode,
  options?: { tone?: ToastTone; duration?: number },
) => void;

export const ToastContext = createContext<ShowToast | null>(null);

/** Shows a toast: `toast(t('seats.lost'), { tone: 'danger' })`. */
export function useToast(): ShowToast {
  const show = use(ToastContext);
  if (!show) throw new Error('useToast must be used inside <ToastProvider>');
  return show;
}

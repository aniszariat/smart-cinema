/**
 * Opening a dialog moves focus to the dialog itself rather than its first button, so screen
 * readers read its title first and the close button's tooltip doesn't pop up on its own.
 */
export function focusSelf(event: Event): void {
  event.preventDefault();
  (event.currentTarget as HTMLElement | null)?.focus();
}

export const overlayClass =
  'fixed inset-0 z-40 animate-fade-in bg-[rgb(10_6_8/0.62)] data-[state=closed]:animate-none';

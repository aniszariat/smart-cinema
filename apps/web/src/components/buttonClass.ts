import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'on-media';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'border-transparent bg-primary text-white hover:bg-primary-hover',
  secondary: 'border-border-strong text-text hover:bg-hover',
  ghost: 'border-transparent text-text hover:bg-hover',
  danger: 'border-danger text-danger hover:bg-hover',
  // On posters and backdrops: white on a dark veil, whatever the theme.
  'on-media': 'border-white/55 bg-black/35 text-white hover:bg-black/60',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-3 text-small',
  md: 'min-h-11 px-4.5 text-body',
  lg: 'min-h-13 px-6 text-[1.0625rem]',
};

export const buttonBase =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-control border font-medium leading-[1.2] whitespace-nowrap no-underline transition-colors duration-120 ease-standard disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:opacity-60';

export function buttonClass({
  variant = 'secondary',
  size = 'md',
  block = false,
}: { variant?: ButtonVariant; size?: ButtonSize; block?: boolean } = {}): string {
  return cx(buttonBase, VARIANTS[variant], SIZES[size], block && 'w-full');
}

import { cx } from './cx';

/**
 * The logo mark (docs/06 §2): a crimson rounded square with a white play triangle and a gold
 * spark. The square takes `--color-logo`, the deeper red in the light theme.
 */
export function LogoMark({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={cx('shrink-0', className)}
    >
      <rect x="1" y="1" width="30" height="30" rx="8" fill="var(--color-logo)" />
      <path
        d="M12.6 9.6v12.8c0 .9 1 1.4 1.7.9l9.7-6.4c.6-.4.6-1.4 0-1.8l-9.7-6.4c-.7-.5-1.7 0-1.7.9z"
        fill="#fff"
      />
      <path d="M25.2 3.4l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" fill="#F2B84B" />
    </svg>
  );
}

/**
 * Mark and wordmark. The wordmark is part of the logo artwork, so it reads "Smart Cinema" in
 * every language and stays left to right; it is hidden from screen readers, and the element
 * that contains the logo gives the accessible name (the app name from the translations).
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span
        dir="ltr"
        aria-hidden="true"
        className="font-brand text-[1.3125rem] leading-none font-medium whitespace-nowrap text-text"
      >
        Smart <span className="text-brand">Cinema</span>
      </span>
    </span>
  );
}

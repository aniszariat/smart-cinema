import { cx } from './cx';

/** Placeholder shape for content that takes over a second to load. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx('block animate-pulse rounded-control bg-surface-raised', className)}
    />
  );
}

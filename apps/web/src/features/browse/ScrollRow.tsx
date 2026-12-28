import { useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '../../components/IconButton';

/**
 * A titled row of cards that scrolls sideways, with previous / next buttons from 640 px. The row is a
 * named region that takes focus, so keyboard users can scroll it with the arrow keys.
 */
export function ScrollRow({
  title,
  className,
  children,
}: {
  title: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const rowRef = useRef<HTMLDivElement>(null);

  const scroll = (towardsEnd: boolean) => {
    const row = rowRef.current;
    if (!row) return;
    // In a right-to-left page, the end of the row is on the left.
    const rtl = getComputedStyle(row).direction === 'rtl';
    const amount = row.clientWidth * 0.8 * (towardsEnd ? 1 : -1) * (rtl ? -1 : 1);
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollBy({ left: amount, behavior: smooth ? 'smooth' : 'instant' });
  };

  return (
    <div className={className}>
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 id={titleId} className="text-h2">
          {title}
        </h2>
        <div className="hidden gap-2 sm:flex">
          <IconButton
            icon="chevron-start"
            variant="bordered"
            label={t('common.previous')}
            onClick={() => {
              scroll(false);
            }}
          />
          <IconButton
            icon="chevron-end"
            variant="bordered"
            label={t('common.next')}
            onClick={() => {
              scroll(true);
            }}
          />
        </div>
      </div>
      <div
        ref={rowRef}
        role="region"
        aria-labelledby={titleId}
        tabIndex={0}
        className="scroll-row grid snap-x snap-mandatory auto-cols-[minmax(150px,44%)] grid-flow-col gap-4 rounded-card pb-3 sm:auto-cols-[196px] [&>*]:snap-start"
      >
        {children}
      </div>
    </div>
  );
}

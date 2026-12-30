import type { ReactNode } from 'react';

import { cx } from '../../../components/cx';
import { Icon } from '../../../components/Icon';
import { Skeleton } from '../../../components/Skeleton';

export type Trend = 'up' | 'down' | 'same' | 'none';

/**
 * A key figure: what it is, the number, and how it compares with an earlier period. A rise is
 * green with an arrow; a fall is muted with an arrow, so neither relies on colour.
 */
export function StatCard({
  label,
  value,
  unit,
  trend,
  comparison,
  loading = false,
  size = 'lg',
}: {
  label: string;
  value?: ReactNode;
  unit?: string;
  trend?: Trend;
  comparison?: string;
  loading?: boolean;
  size?: 'lg' | 'md';
}) {
  return (
    <div className="flex min-w-0 flex-[1_1_12.5rem] flex-col gap-1.5 rounded-card border border-border bg-surface p-5">
      <dt className="text-small text-muted">{label}</dt>
      {loading ? (
        <dd>
          <Skeleton className="h-10 w-28" />
        </dd>
      ) : (
        <>
          <dd
            className={cx(
              'font-heading font-semibold tabular-nums',
              size === 'lg' ? 'text-[2rem] leading-10' : 'text-[1.75rem] leading-9',
            )}
          >
            {value}
            {unit && <span className="text-body font-medium text-muted"> {unit}</span>}
          </dd>
          {comparison && (
            <dd
              className={cx(
                'flex items-center gap-1.5 text-caption',
                trend === 'up' ? 'text-success' : 'text-muted',
              )}
            >
              {(trend === 'up' || trend === 'down') && (
                <Icon name={trend === 'up' ? 'trend-up' : 'trend-down'} size={14} />
              )}
              {comparison}
            </dd>
          )}
        </>
      )}
    </div>
  );
}

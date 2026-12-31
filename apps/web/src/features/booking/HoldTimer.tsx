import { HOLD_MINUTES } from '@smart-cinema/shared';
import { useTranslation } from 'react-i18next';

import { cx } from '../../components/cx';
import { Icon } from '../../components/Icon';
import { formatCountdown, WARNING_SECONDS } from './countdown';
import { useSecondsLeft } from './hold';

/**
 * The hold's countdown, turning to the warning colour at 2:00 (docs/06 §6). Before the first seat it
 * shows the full time, greyed out. It is not a live region: the warnings come as messages.
 */
export function HoldTimer({ deadline }: { deadline: number | null }) {
  return deadline === null ? <TimerChip seconds={null} /> : <LiveTimer deadline={deadline} />;
}

function LiveTimer({ deadline }: { deadline: number }) {
  return <TimerChip seconds={useSecondsLeft(deadline)} />;
}

function TimerChip({ seconds }: { seconds: number | null }) {
  const { t } = useTranslation();
  return (
    <div
      className={cx(
        'num inline-flex h-9.5 items-center gap-1.5 rounded-full border bg-surface px-3 leading-none font-semibold whitespace-nowrap',
        seconds === null && 'border-border-strong text-muted',
        seconds !== null && seconds <= WARNING_SECONDS && 'border-warning text-warning',
        seconds !== null && seconds > WARNING_SECONDS && 'border-border-strong',
      )}
    >
      <span className="sr-only">{t('seats.timeLeft')}</span>
      <Icon name="clock" size={16} />
      <span data-testid="hold-timer">{formatCountdown(seconds ?? HOLD_MINUTES * 60)}</span>
    </div>
  );
}

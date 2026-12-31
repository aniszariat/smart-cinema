import { useTranslation } from 'react-i18next';

import { cx } from '../../components/cx';
import { Icon } from '../../components/Icon';

const STEPS = ['seats', 'payment', 'ticket'] as const;

/** Where the visitor is in the booking: seats, payment, ticket. */
export function BookingSteps({ current }: { current: (typeof STEPS)[number] }) {
  const { t } = useTranslation();
  const currentIndex = STEPS.indexOf(current);
  return (
    <ol
      aria-label={t('steps.label')}
      className="my-5 flex list-none flex-wrap items-center gap-2 p-0 text-small text-muted"
    >
      {STEPS.map((step, index) => {
        const done = index < currentIndex;
        const now = index === currentIndex;
        return (
          <li
            key={step}
            aria-current={now ? 'step' : undefined}
            className={cx(
              'flex items-center gap-2',
              index > 0 && "before:h-px before:w-6 before:bg-border-strong before:content-['']",
              (done || now) && 'text-text',
              now && 'font-medium',
            )}
          >
            <span
              className={cx(
                'grid size-6 place-items-center rounded-full border text-caption font-semibold',
                now && 'border-text bg-text text-bg',
                done && 'border-success text-success',
                !now && !done && 'border-border-strong',
              )}
            >
              {done ? <Icon name="check" size={14} /> : index + 1}
            </span>
            {t(`steps.${step}`)}
          </li>
        );
      })}
    </ol>
  );
}

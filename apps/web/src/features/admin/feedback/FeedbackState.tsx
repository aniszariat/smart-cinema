import type { FeedbackReason, FeedbackStatus } from '@smart-cinema/shared';

import { useAdminT } from '../i18n';
import { StateChip } from '../shell/StateChip';

/** New (amber), acknowledged or resolved (green), each with an icon. */
export function FeedbackState({ status }: { status: FeedbackStatus }) {
  const { t } = useAdminT();
  const label = t(`feedback.state.${status}`);
  if (status === 'new') {
    return (
      <StateChip tone="warning" icon="alert">
        {label}
      </StateChip>
    );
  }
  if (status === 'acknowledged') {
    return (
      <StateChip tone="muted" icon="eye">
        {label}
      </StateChip>
    );
  }
  return (
    <StateChip tone="success" icon="check">
      {label}
    </StateChip>
  );
}

/** What went wrong, as the customer ticked it; "No problem reported" when nothing was. */
export function ReasonChips({ reasons }: { reasons: readonly FeedbackReason[] }) {
  const { t } = useAdminT();
  return (
    <>
      {reasons.length === 0 ? (
        <span className="rounded-full border border-border px-2 py-0.5 text-caption text-muted">
          {t('dashboard.noProblem')}
        </span>
      ) : (
        reasons.map((reason) => (
          <span
            key={reason}
            className="rounded-full border border-border-strong px-2 py-0.5 text-caption"
          >
            {t(`feedback.reason.${reason}`, { ns: 'translation' })}
          </span>
        ))
      )}
    </>
  );
}

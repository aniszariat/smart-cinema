import type { AdminBookingStatus } from '@smart-cinema/shared';

import { useAdminT } from '../i18n';
import { StateChip } from '../shell/StateChip';

/** Confirmed, checked in or cancelled, with an icon. */
export function BookingState({ status }: { status: AdminBookingStatus }) {
  const { t } = useAdminT();
  const label = t(`bookings.state.${status}`);
  if (status === 'confirmed') {
    return (
      <StateChip tone="success" icon="check">
        {label}
      </StateChip>
    );
  }
  if (status === 'checked_in') {
    return (
      <StateChip tone="muted" icon="ticket">
        {label}
      </StateChip>
    );
  }
  return (
    <StateChip tone="danger" icon="close">
      {label}
    </StateChip>
  );
}

import { getBookingCalendar, type Booking } from '@smart-cinema/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/toastContext';
import { apiRequest } from '../../lib/api';

/**
 * "Add to calendar" (docs/01 T-01): downloads the booking as an `.ics` file that any calendar app
 * opens. The file comes from the API, which knows the times in Africa/Tunis.
 */
export function CalendarButton({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const lang = useLocale();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      loading={busy}
      onClick={() => {
        setBusy(true);
        apiRequest(getBookingCalendar, { params: { id: booking.id }, language: lang })
          .then(
            (text) => {
              const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
              const link = document.createElement('a');
              link.href = url;
              link.download = `${booking.reference}.ics`;
              link.click();
              setTimeout(() => {
                URL.revokeObjectURL(url);
              }, 1000);
            },
            () => {
              toast(t('confirmation.calendarFailed'), { tone: 'danger' });
            },
          )
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <Icon name="calendar" />
      {t('confirmation.calendar')}
    </Button>
  );
}

import { resendVerification, type Locale } from '@smart-cinema/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../app/language';
import { Button } from '../../components/Button';
import { useToast } from '../../components/toastContext';
import { apiRequest } from '../../lib/api';
import { useAuth } from './authContext';

/** Sends the confirmation link again to the signed-in customer. */
export function ResendButton({
  block = false,
  size,
  label,
}: {
  block?: boolean;
  size?: 'sm';
  label?: string;
}) {
  const { t } = useTranslation();
  const lang = useLocale();
  const auth = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={block ? 'primary' : 'secondary'}
      size={size}
      block={block}
      loading={busy}
      onClick={() => {
        setBusy(true);
        resendLink(lang)
          .then(
            () => {
              toast(t('auth.linkSent', { email: auth.user?.email ?? '' }), { tone: 'success' });
            },
            () => {
              toast(t('auth.error.generic'), { tone: 'danger' });
            },
          )
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      {label ?? (block ? t('auth.newLink') : t('auth.banner.resend'))}
    </Button>
  );
}

function resendLink(lang: Locale): Promise<void> {
  return apiRequest(resendVerification, { language: lang });
}

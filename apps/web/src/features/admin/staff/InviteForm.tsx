import { inviteStaff, type StaffRole } from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useLocale } from '../../../app/language';
import { Button } from '../../../components/Button';
import { SelectField, TextField } from '../../../components/Field';
import { useToast } from '../../../components/toastContext';
import { ApiError, apiRequest } from '../../../lib/api';
import { email, personName, required } from '../../auth/formRules';
import { useForm } from '../../auth/useForm';
import { useFormAlert, failure } from '../../auth/useFormAlert';
import { useAdminT } from '../i18n';
import { adminCinemasQuery } from '../queries';
import { useAdminScope } from '../scope';
import { refreshStaff } from './queries';

const ROLES: readonly StaffRole[] = ['door_staff', 'cinema_manager'];

/**
 * "Invite": a new staff member gets an email with a link to choose their password (docs/02 §5.4).
 * A manager invites door staff for their own cinema; a super admin chooses the role and the cinema,
 * the one picked in the top bar at first. Beside it, the email they will receive.
 */
export function InviteForm() {
  const { t } = useAdminT();
  const { t: siteT } = useTranslation();
  const lang = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const alert = useFormAlert();
  const { isSuper, cinemaId, user } = useAdminScope();
  const cinemas = useQuery({ ...adminCinemasQuery(lang), enabled: isSuper }).data?.cinemas;
  const titleId = useId();
  const [sending, setSending] = useState(false);
  const [taken, setTaken] = useState<string | null>(null);

  const initial = {
    firstName: '',
    lastName: '',
    email: '',
    role: 'door_staff',
    cinemaId: cinemaId ?? '',
  };
  const form = useForm(
    { firstName: personName, lastName: personName, email, role: required, cinemaId: required },
    initial,
  );
  const value = (key: keyof typeof initial) => String(form.values[key]);
  const errorOf = (key: keyof typeof initial) => {
    const error = form.field(key).error;
    return error ? siteT(error) : undefined;
  };
  const role = (isSuper ? value('role') : 'door_staff') as StaffRole;
  const cinemaName = isSuper
    ? cinemas?.find((cinema) => cinema.id === value('cinemaId'))?.name
    : user.cinema?.name;

  const send = async (values: Record<keyof typeof initial, string | boolean>) => {
    alert.clear();
    setSending(true);
    try {
      const member = await apiRequest(inviteStaff, {
        body: {
          firstName: String(values.firstName).trim(),
          lastName: String(values.lastName).trim(),
          email: String(values.email).trim(),
          role,
          cinemaId: isSuper ? String(values.cinemaId) : (user.cinema?.id ?? ''),
          language: lang,
        },
        language: lang,
      });
      for (const key of ['firstName', 'lastName', 'email'] as const) form.set(key, '');
      await refreshStaff(queryClient);
      toast(t('staff.invited', { email: member.email }), { tone: 'success' });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'EMAIL_TAKEN') {
        setTaken(String(values.email));
      } else {
        alert.show(t(failure(error, {}), { ns: 'translation' }));
      }
    } finally {
      setSending(false);
    }
  };

  const emailError =
    taken !== null && taken === value('email') ? t('staff.emailTaken') : errorOf('email');

  return (
    <div className="grid min-w-0 gap-6 xl:sticky xl:top-20">
      <form
        aria-labelledby={titleId}
        noValidate
        onSubmit={(event) => {
          const values = form.submit(event);
          if (values) void send(values);
        }}
        className="grid gap-4 rounded-card border border-border bg-surface p-5 sm:p-6"
      >
        <h2 id={titleId} className="font-heading text-h3 font-medium">
          {t(isSuper ? 'staff.inviteTitle' : 'staff.inviteDoorTitle')}
        </h2>
        {alert.node}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <TextField
            {...form.field('firstName')}
            label={t('staff.firstName')}
            autoComplete="off"
            value={value('firstName')}
            error={errorOf('firstName')}
            onChange={(event) => {
              form.set('firstName', event.currentTarget.value);
            }}
          />
          <TextField
            {...form.field('lastName')}
            label={t('staff.lastName')}
            autoComplete="off"
            value={value('lastName')}
            error={errorOf('lastName')}
            onChange={(event) => {
              form.set('lastName', event.currentTarget.value);
            }}
          />
        </div>
        <TextField
          {...form.field('email')}
          type="email"
          label={t('staff.email')}
          autoComplete="off"
          value={value('email')}
          error={emailError}
          onChange={(event) => {
            form.set('email', event.currentTarget.value);
          }}
        />
        {isSuper ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
            <SelectField
              name="role"
              label={t('staff.role')}
              value={value('role')}
              onChange={(event) => {
                form.set('role', event.currentTarget.value);
              }}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`role.${r}`)}
                </option>
              ))}
            </SelectField>
            <SelectField
              name="cinemaId"
              label={t('staff.cinema')}
              value={value('cinemaId')}
              error={errorOf('cinemaId')}
              onChange={(event) => {
                form.set('cinemaId', event.currentTarget.value);
              }}
            >
              <option value="">{t('staff.chooseCinema')}</option>
              {cinemas?.map((cinema) => (
                <option key={cinema.id} value={cinema.id}>
                  {cinema.isActive ? cinema.name : t('topbar.inactive', { name: cinema.name })}
                </option>
              ))}
              {!cinemas && cinemaId && <option value={cinemaId}>…</option>}
            </SelectField>
          </div>
        ) : (
          <div className="grid gap-1.5">
            <span className="text-small text-muted">{t('staff.roleAndCinema')}</span>
            <span className="font-medium">
              {t('role.door_staff')} · {user.cinema?.name}
            </span>
          </div>
        )}
        <Button type="submit" variant="primary" loading={sending} className="justify-self-start">
          {t('staff.send')}
        </Button>
      </form>
      <MailPreview
        firstName={value('firstName').trim()}
        role={role}
        cinema={cinemaName ?? t('staff.mailYourCinema')}
        inviter={`${user.firstName} ${user.lastName}`}
      />
    </div>
  );
}

/** The invitation as it will arrive: a preview, so the inviter knows what the person reads. */
function MailPreview({
  firstName,
  role,
  cinema,
  inviter,
}: {
  firstName: string;
  role: StaffRole;
  cinema: string;
  inviter: string;
}) {
  const { t } = useAdminT();
  const { t: siteT } = useTranslation();
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="grid gap-3 rounded-card border border-border bg-surface p-5 sm:p-6"
    >
      <h2 id={titleId} className="font-heading text-h3 font-medium">
        {t('staff.mailTitle')}
      </h2>
      <div className="grid gap-3 rounded-lg border border-border bg-bg p-4 text-small">
        <p className="font-heading font-semibold">{siteT('app.name')}</p>
        <p className="font-semibold">
          {t(role === 'cinema_manager' ? 'staff.mailSubjectManager' : 'staff.mailSubjectDoor', {
            cinema,
          })}
        </p>
        <p>
          {firstName ? t('staff.mailHello', { name: firstName }) : t('staff.mailHelloPlain')}{' '}
          {t(role === 'cinema_manager' ? 'staff.mailBodyManager' : 'staff.mailBodyDoor', {
            inviter,
            cinema,
          })}
        </p>
        <span className="inline-flex h-10 items-center justify-self-start rounded-control bg-primary px-4 font-semibold text-white">
          {t('staff.mailButton')}
        </span>
        <p className="text-caption text-muted">{t('staff.mailFooter')}</p>
      </div>
    </section>
  );
}

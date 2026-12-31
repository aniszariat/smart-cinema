import { resendInvitation, updateStaff, type StaffMember } from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';

import { useLocale } from '../../../app/language';
import { cx } from '../../../components/cx';
import { useToast } from '../../../components/toastContext';
import { ApiError, apiRequest } from '../../../lib/api';
import { failure } from '../../auth/useFormAlert';
import { formatDayTime, formatMoment } from '../format';
import { useAdminT } from '../i18n';
import { useAdminScope } from '../scope';
import { useScopeName } from '../scopeName';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import { StateChip } from '../shell/StateChip';
import { cellClass, headCellClass, tableClass, tableScrollClass } from '../shell/table';
import { useMinute } from '../showtimes/clock';
import { InviteForm } from './InviteForm';
import { refreshStaff, staffQuery } from './queries';

/**
 * AD-08: the staff the user manages, turned off and on again, the invitations still waiting for a
 * password, and a form to invite someone. A manager sees the door staff of their cinema; a super
 * admin the managers and door staff of the cinema chosen in the top bar, or of every cinema.
 */
export function StaffPage() {
  const { t } = useAdminT();
  const lang = useLocale();
  const { isSuper, cinemaId } = useAdminScope();
  const scopeName = useScopeName();
  const staff = useQuery(staffQuery(lang, cinemaId));
  const showCinema = isSuper && cinemaId === undefined;

  return (
    <AdminPage
      title={t(isSuper ? 'nav.staff' : 'nav.doorStaff')}
      lead={
        isSuper
          ? cinemaId
            ? t('staff.leadCinema', { cinema: scopeName })
            : t('staff.leadAll')
          : t('staff.leadManager', { cinema: scopeName })
      }
    >
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-6">
          <Section title={t('staff.team')} pad={!staff.data}>
            <Loaded query={staff}>
              {(data) => (
                <TeamTable
                  members={data.users.filter((m) => m.status !== 'invited')}
                  showRole={isSuper}
                  showCinema={showCinema}
                />
              )}
            </Loaded>
          </Section>
          <Section title={t('staff.waiting')} pad={!staff.data}>
            <Loaded query={staff}>
              {(data) => (
                <PendingTable
                  members={data.users.filter((m) => m.status === 'invited')}
                  showRole={isSuper}
                  showCinema={showCinema}
                />
              )}
            </Loaded>
          </Section>
        </div>
        <InviteForm />
      </div>
    </AdminPage>
  );
}

function Section({ title, pad, children }: { title: string; pad: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0 rounded-card border border-border bg-surface">
      <h2 id={id} className="px-5 pt-5 pb-3 font-heading text-h3 font-medium sm:px-6">
        {title}
      </h2>
      <div className={cx(pad && 'px-5 pb-6 sm:px-6')}>{children}</div>
    </section>
  );
}

/** "WM" for Walid Mejri, beside the name. */
function Initials({ member }: { member: StaffMember }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-raised text-caption font-semibold text-muted"
    >
      {`${member.firstName.charAt(0)}${member.lastName.charAt(0)}`.toUpperCase()}
    </span>
  );
}

function Person({ member, initials = false }: { member: StaffMember; initials?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      {initials && <Initials member={member} />}
      <span className="grid min-w-0 gap-0.5">
        <span className="font-semibold">
          {member.firstName} {member.lastName}
        </span>
        <span className="text-caption font-normal text-muted">
          <bdi>{member.email}</bdi>
        </span>
      </span>
    </span>
  );
}

/** The action column's heading: visible to screen readers only, as in the approved design. */
function ActionsHead() {
  const { t } = useAdminT();
  return (
    <th scope="col" className={headCellClass}>
      <span className="sr-only">{t('staff.col.actions')}</span>
    </th>
  );
}

/** A quiet text button in a table row, such as "Turn off". */
function RowButton({
  label,
  busy,
  onClick,
  children,
}: {
  label: string;
  busy: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-busy={busy || undefined}
      disabled={busy}
      onClick={onClick}
      className="min-h-10 cursor-pointer rounded-control px-2 font-medium whitespace-nowrap text-link underline-offset-4 hover:underline disabled:cursor-wait disabled:opacity-60"
    >
      {children}
    </button>
  );
}

function useStaffAction() {
  const { t } = useAdminT();
  const lang = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (member: StaffMember, action: () => Promise<string>) => {
    setBusy(member.id);
    try {
      toast(await action(), { tone: 'success' });
    } catch (error) {
      toast(
        error instanceof ApiError && error.code === 'INVITE_ACCEPTED'
          ? t('staff.alreadyAccepted', { name: member.firstName })
          : t(failure(error, {}), { ns: 'translation' }),
        { tone: 'danger' },
      );
    } finally {
      await refreshStaff(queryClient);
      setBusy(null);
    }
  };

  return {
    busy,
    setDisabled: (member: StaffMember, disabled: boolean) =>
      run(member, async () => {
        await apiRequest(updateStaff, {
          params: { id: member.id },
          body: { disabled },
          language: lang,
        });
        const name = `${member.firstName} ${member.lastName}`;
        return disabled ? t('staff.turnedOff', { name }) : t('staff.turnedOn', { name });
      }),
    resend: (member: StaffMember) =>
      run(member, async () => {
        await apiRequest(resendInvitation, { params: { id: member.id }, language: lang });
        return t('staff.resent', { email: member.email });
      }),
  };
}

/** The role, with the cinema under it when every cinema is shown. */
function RoleCell({ member, showCinema }: { member: StaffMember; showCinema: boolean }) {
  const { t } = useAdminT();
  return (
    <>
      <span className="block whitespace-nowrap">{t(`role.${member.role}`)}</span>
      {showCinema && <span className="block text-small text-muted">{member.cinema.name}</span>}
    </>
  );
}

function TeamTable({
  members,
  showRole,
  showCinema,
}: {
  members: readonly StaffMember[];
  showRole: boolean;
  showCinema: boolean;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const action = useStaffAction();
  const now = new Date(useMinute());
  const columns = ['name', ...(showRole ? ['role'] : []), 'status', 'lastCheckIn'];
  return (
    <div className={tableScrollClass}>
      <table className={cx(tableClass, 'min-w-150')}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className={cx(headCellClass, 'whitespace-nowrap')}>
                {column === 'role' && showCinema
                  ? t('staff.roleAndCinema')
                  : t(`staff.col.${column}`)}
              </th>
            ))}
            <ActionsHead />
          </tr>
        </thead>
        <tbody>
          {members.length === 0 && (
            <tr>
              <td
                colSpan={columns.length + 1}
                className={cx(cellClass, 'py-8 text-center text-muted')}
              >
                {t('staff.noTeam')}
              </td>
            </tr>
          )}
          {members.map((member) => {
            const off = member.status === 'disabled';
            const name = `${member.firstName} ${member.lastName}`;
            return (
              <tr key={member.id}>
                <th scope="row" className={cellClass}>
                  <Person member={member} initials />
                </th>
                {showRole && (
                  <td className={cellClass}>
                    <RoleCell member={member} showCinema={showCinema} />
                  </td>
                )}
                <td className={cellClass}>
                  {off ? (
                    <StateChip tone="muted" icon="minus">
                      {t('staff.state.disabled')}
                    </StateChip>
                  ) : (
                    <StateChip tone="success" icon="check">
                      {t('staff.state.active')}
                    </StateChip>
                  )}
                </td>
                <td className={cx(cellClass, 'whitespace-nowrap tabular-nums')}>
                  {member.lastCheckInAt
                    ? formatMoment(member.lastCheckInAt, now, lang, t)
                    : member.role === 'door_staff'
                      ? t('staff.never')
                      : '—'}
                </td>
                <td className={cx(cellClass, 'text-end')}>
                  <RowButton
                    label={t(off ? 'staff.turnOnName' : 'staff.turnOffName', { name })}
                    busy={action.busy === member.id}
                    onClick={() => void action.setDisabled(member, !off)}
                  >
                    {t(off ? 'staff.turnOn' : 'staff.turnOff')}
                  </RowButton>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PendingTable({
  members,
  showRole,
  showCinema,
}: {
  members: readonly StaffMember[];
  showRole: boolean;
  showCinema: boolean;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const action = useStaffAction();
  const now = new Date(useMinute());
  const columns = ['invited', ...(showRole ? ['role'] : []), 'sent', 'link'];
  return (
    <div className={tableScrollClass}>
      <table className={cx(tableClass, 'min-w-150')}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className={cx(headCellClass, 'whitespace-nowrap')}>
                {column === 'role' && showCinema
                  ? t('staff.roleAndCinema')
                  : t(`staff.col.${column}`)}
              </th>
            ))}
            <ActionsHead />
          </tr>
        </thead>
        <tbody>
          {members.length === 0 && (
            <tr>
              <td
                colSpan={columns.length + 1}
                className={cx(cellClass, 'py-8 text-center text-muted')}
              >
                {t('staff.noneWaiting')}
              </td>
            </tr>
          )}
          {members.map((member) => {
            const invitation = member.invitation;
            return (
              <tr key={member.id}>
                <th scope="row" className={cellClass}>
                  <Person member={member} />
                </th>
                {showRole && (
                  <td className={cellClass}>
                    <RoleCell member={member} showCinema={showCinema} />
                  </td>
                )}
                <td className={cx(cellClass, 'whitespace-nowrap tabular-nums')}>
                  {invitation ? formatMoment(invitation.sentAt, now, lang, t) : '—'}
                </td>
                <td className={cellClass}>
                  {!invitation || invitation.expired ? (
                    <StateChip tone="warning" icon="alert">
                      {t('staff.expired')}
                    </StateChip>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-muted tabular-nums">
                      {t('staff.validUntil', {
                        when: formatDayTime(invitation.expiresAt, lang),
                      })}
                    </span>
                  )}
                </td>
                <td className={cx(cellClass, 'text-end')}>
                  <RowButton
                    label={t('staff.resendName', {
                      name: `${member.firstName} ${member.lastName}`,
                    })}
                    busy={action.busy === member.id}
                    onClick={() => void action.resend(member)}
                  >
                    {t('staff.resend')}
                  </RowButton>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

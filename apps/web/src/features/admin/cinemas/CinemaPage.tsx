import {
  tunisToday,
  updateCinema,
  type AdminCinema,
  type AdminScreen,
  type Locale,
} from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link, useParams } from 'react-router';

import { useLocale } from '../../../app/language';
import { Badge } from '../../../components/Badge';
import { Button } from '../../../components/Button';
import { buttonClass } from '../../../components/buttonClass';
import { cx } from '../../../components/cx';
import { Icon } from '../../../components/Icon';
import { useToast } from '../../../components/toastContext';
import { apiRequest } from '../../../lib/api';
import { formatDay } from '../../../lib/format';
import { useForm } from '../../auth/useForm';
import { failure, useFormAlert } from '../../auth/useFormAlert';
import { isNotFound } from '../../browse/notFound';
import { useAdminT } from '../i18n';
import { useAdminPath } from '../paths';
import { adminCinemasQuery } from '../queries';
import { useAdminScope } from '../scope';
import { AdminNotice } from '../shell/AdminNotice';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import { Panel } from '../shell/Panel';
import { cellClass, headCellClass, tableClass, tableScrollClass } from '../shell/table';
import { CINEMA_RULES, cinemaInput, cinemaValues } from './cinemaForm';
import { CinemaFields } from './CinemaFields';
import { PriceList } from './PriceList';
import { adminCinemaQuery, refreshCinemas } from './queries';
import { ScreenDialog } from './ScreenDialog';
import { ActiveStatus } from './status';

/** A cinema's details, screens and price list (docs/01 AD-01, AD-02, AD-05). */
export function CinemaPage() {
  const { cinemaId = '' } = useParams();
  const { t } = useAdminT();
  const lang = useLocale();
  const path = useAdminPath();
  const { isSuper } = useAdminScope();
  const cinema = useQuery(adminCinemaQuery(cinemaId, lang));

  if (isNotFound(cinema.error)) {
    return (
      <AdminNotice
        icon="building"
        title={t('cinema.notFound')}
        action={
          <Link
            to={isSuper ? path('cinemas') : path()}
            className={buttonClass({ variant: 'secondary' })}
          >
            {t(isSuper ? 'cinema.toCinemas' : 'gate.toDashboard')}
          </Link>
        }
      >
        {t('cinema.notFoundBody')}
      </AdminNotice>
    );
  }
  if (!cinema.data) {
    return (
      <AdminPage title={t(isSuper ? 'nav.cinemas' : 'nav.screens')}>
        <Loaded query={cinema}>{() => null}</Loaded>
      </AdminPage>
    );
  }
  return <CinemaView cinema={cinema.data} />;
}

function CinemaView({ cinema }: { cinema: AdminCinema }) {
  const { t } = useAdminT();
  const path = useAdminPath();
  const { isSuper, setCinemaId } = useAdminScope();
  const formId = useId();
  const screens = t('cinema.screens', { count: cinema.screens.length });
  return (
    <AdminPage
      title={cinema.name}
      lead={
        cinema.manager
          ? t('cinema.lead', { city: cinema.city.name, screens, manager: cinema.manager.name })
          : t('cinema.leadNoManager', { city: cinema.city.name, screens })
      }
      breadcrumb={
        isSuper
          ? [{ label: t('nav.cinemas'), to: path('cinemas') }, { label: cinema.name }]
          : undefined
      }
      actions={
        <>
          <Link
            to={path('showtimes')}
            onClick={() => {
              if (isSuper) setCinemaId(cinema.id);
            }}
            className={buttonClass({ variant: 'secondary' })}
          >
            {t('dashboard.openPlanner')}
          </Link>
          {isSuper && (
            <Button type="submit" variant="primary" form={formId}>
              {t('form.saveChanges')}
            </Button>
          )}
        </>
      }
    >
      {isSuper ? (
        <DetailsForm key={cinema.id} cinema={cinema} formId={formId} />
      ) : (
        <DetailsList cinema={cinema} />
      )}
      <ScreensPanel cinema={cinema} />
      <PriceList cinemaId={cinema.id} />
    </AdminPage>
  );
}

/** Super admins change the details; the header's "Save changes" sends this form. */
function DetailsForm({ cinema, formId }: { cinema: AdminCinema; formId: string }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const queryClient = useQueryClient();
  const toast = useToast();
  const alert = useFormAlert();
  const cities = useQuery(adminCinemasQuery(lang)).data?.cities ?? [cinema.city];
  const form = useForm(CINEMA_RULES, cinemaValues(cinema));
  return (
    <Panel title={t('cinema.details')} note={t('cinema.detailsNote')}>
      <form
        id={formId}
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          const values = form.submit(event);
          if (!values) return;
          alert.clear();
          apiRequest(updateCinema, {
            params: { id: cinema.id },
            body: cinemaInput(values),
            language: lang,
          }).then(
            async (saved) => {
              await refreshCinemas(queryClient);
              toast(t('cinema.saved', { name: saved.name }), { tone: 'success' });
            },
            (error: unknown) => {
              alert.show(t(failure(error, {}), { ns: 'translation' }));
            },
          );
        }}
      >
        {alert.node}
        <CinemaFields form={form} cities={cities} className="sm:grid-cols-2 lg:grid-cols-3" />
      </form>
    </Panel>
  );
}

/** Managers read their cinema's details: a super admin changes them. */
function DetailsList({ cinema }: { cinema: AdminCinema }) {
  const { t } = useAdminT();
  const items: [string, string][] = [
    [t('cinema.field.address'), cinema.address],
    [t('cinema.field.phone'), cinema.phone],
    [t('cinema.field.preshow'), t('unit.minutes', { count: cinema.preshowMinutes })],
    [t('cinema.field.cleaning'), t('unit.minutes', { count: cinema.cleaningMinutes })],
  ];
  return (
    <Panel title={t('cinema.details')} note={t('cinema.detailsNoteManager')}>
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(([label, value]) => (
          <div key={label} className="grid gap-0.5">
            <dt className="text-caption text-muted">{label}</dt>
            <dd className="text-small">
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function layoutDate(iso: string, lang: Locale): string {
  return formatDay(tunisToday(new Date(iso)), lang, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** AD-02: the cinema's screens, their capacity and layout version, and the ways to change them. */
function ScreensPanel({ cinema }: { cinema: AdminCinema }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const path = useAdminPath();
  // undefined: adding a screen; null: closed.
  const [editing, setEditing] = useState<AdminScreen | undefined | null>(null);
  return (
    <Panel
      title={t('cinema.screensTitle')}
      note={t('cinema.screensNote')}
      flush
      action={
        <Button
          variant="secondary"
          onClick={() => {
            setEditing(undefined);
          }}
        >
          <Icon name="plus" />
          {t('cinema.addScreen')}
        </Button>
      }
    >
      {cinema.screens.length === 0 ? (
        <p className="px-5 pb-6 text-muted sm:px-6">{t('cinema.noScreens')}</p>
      ) : (
        <div className={tableScrollClass}>
          <table className={cx(tableClass, 'min-w-180')}>
            <thead>
              <tr>
                <th scope="col" className={cx(headCellClass, 'ps-5 sm:ps-6')}>
                  {t('cinema.col.screen')}
                </th>
                <th scope="col" className={headCellClass}>
                  {t('cinema.col.formats')}
                </th>
                <th scope="col" className={headCellClass}>
                  {t('cinema.col.capacity')}
                </th>
                <th scope="col" className={headCellClass}>
                  {t('cinema.col.layout')}
                </th>
                <th scope="col" className={cx(headCellClass, 'pe-5 sm:pe-6')}>
                  {t('cinema.col.actions')}
                </th>
              </tr>
            </thead>
            <tbody>
              {cinema.screens.map((screen) => (
                <tr key={screen.id}>
                  <th scope="row" className={cx(cellClass, 'ps-5 sm:ps-6')}>
                    <span className="flex flex-wrap items-center gap-2 font-semibold whitespace-nowrap">
                      {screen.name}
                      {!screen.isActive && <ActiveStatus active={false} off="cinema.screenOff" />}
                    </span>
                  </th>
                  <td className={cellClass}>
                    <span className="flex flex-wrap gap-1.5">
                      {screen.formats.map((format) => (
                        <Badge key={format}>{format}</Badge>
                      ))}
                    </span>
                  </td>
                  <td className={cellClass}>
                    {screen.layoutVersion === 0
                      ? t('cinema.noSeats')
                      : t('cinema.capacity', {
                          people: t('cinema.people', { count: screen.capacity }),
                          couples:
                            screen.coupleSeats === 0
                              ? t('cinema.couplesNone')
                              : t('cinema.couples', { count: screen.coupleSeats }),
                        })}
                  </td>
                  <td className={cellClass}>
                    {screen.layoutVersion === 0 || !screen.layoutSavedAt ? (
                      <span className="text-muted">{t('cinema.noLayout')}</span>
                    ) : (
                      t('cinema.layoutVersion', {
                        version: screen.layoutVersion,
                        date: layoutDate(screen.layoutSavedAt, lang),
                      })
                    )}
                  </td>
                  <td className={cx(cellClass, 'pe-5 sm:pe-6')}>
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <Link
                        to={path(`screens/${screen.id}/layout`)}
                        className="font-medium text-link underline-offset-4 hover:underline"
                      >
                        {t(screen.layoutVersion === 0 ? 'cinema.drawLayout' : 'cinema.editLayout')}
                      </Link>
                      <button
                        type="button"
                        aria-label={t('cinema.editScreen', { name: screen.name })}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-muted hover:text-text"
                        onClick={() => {
                          setEditing(screen);
                        }}
                      >
                        <Icon name="pencil" size={16} />
                        {t('cinema.edit')}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ScreenDialog
        cinemaId={cinema.id}
        screen={editing ?? undefined}
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      />
    </Panel>
  );
}

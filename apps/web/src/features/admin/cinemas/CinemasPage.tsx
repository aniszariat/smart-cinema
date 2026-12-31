import {
  createCinema,
  normalizeForSearch,
  type AdminCinemaSummary,
  type City,
} from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';

import { useLocale } from '../../../app/language';
import { Badge } from '../../../components/Badge';
import { Button } from '../../../components/Button';
import { cx } from '../../../components/cx';
import { SelectField, TextField } from '../../../components/Field';
import { Icon } from '../../../components/Icon';
import { Sheet } from '../../../components/Sheet';
import { useToast } from '../../../components/toastContext';
import { apiRequest } from '../../../lib/api';
import { useForm } from '../../auth/useForm';
import { failure, useFormAlert } from '../../auth/useFormAlert';
import { useAdminT } from '../i18n';
import { adminCinemasQuery } from '../queries';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import {
  cellClass,
  headCellClass,
  numberCellClass,
  numberHeadClass,
  tableClass,
  tableScrollClass,
} from '../shell/table';
import { CINEMA_RULES, cinemaInput, cinemaValues } from './cinemaForm';
import { CinemaFields } from './CinemaFields';
import { refreshCinemas } from './queries';
import { ActiveStatus } from './status';

type StatusFilter = 'all' | 'active' | 'inactive';

/** AD-01: every cinema of the chain (super admins), with a search and a status filter. */
export function CinemasPage() {
  const { t } = useAdminT();
  const lang = useLocale();
  const cinemas = useQuery(adminCinemasQuery(lang));
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [adding, setAdding] = useState(false);

  const words = normalizeForSearch(query.trim());
  const shown = (cinemas.data?.cinemas ?? []).filter(
    (cinema) =>
      (status === 'all' || cinema.isActive === (status === 'active')) &&
      (!words || normalizeForSearch(`${cinema.name} ${cinema.city.name}`).includes(words)),
  );
  const filtered = words !== '' || status !== 'all';

  return (
    <AdminPage
      title={t('nav.cinemas')}
      lead={t('cinemas.lead')}
      actions={
        <Button
          variant="primary"
          onClick={() => {
            setAdding(true);
          }}
        >
          <Icon name="plus" />
          {t('cinemas.add')}
        </Button>
      }
    >
      <div role="search" className="flex flex-wrap items-end gap-4">
        <TextField
          type="search"
          label={t('cinemas.search')}
          placeholder={t('cinemas.searchPlaceholder')}
          start={<Icon name="search" />}
          value={query}
          onChange={(event) => {
            setQuery(event.currentTarget.value);
          }}
          className="w-full sm:w-80"
        />
        <SelectField
          label={t('cinemas.status')}
          value={status}
          onChange={(event) => {
            setStatus(event.currentTarget.value as StatusFilter);
          }}
          className="w-full sm:w-48"
        >
          <option value="all">{t('cinemas.statusAll')}</option>
          <option value="active">{t('status.active')}</option>
          <option value="inactive">{t('status.inactive')}</option>
        </SelectField>
      </div>

      <section
        aria-label={t('nav.cinemas')}
        className={cx('rounded-card border border-border bg-surface', !cinemas.data && 'p-5')}
      >
        <Loaded query={cinemas}>
          {() => (
            <>
              <CinemaTable
                cinemas={shown}
                empty={
                  filtered ? (
                    <>
                      {t('cinemas.none')}{' '}
                      <button
                        type="button"
                        className="font-medium text-text underline underline-offset-4"
                        onClick={() => {
                          setQuery('');
                          setStatus('all');
                        }}
                      >
                        {t('cinemas.clear')}
                      </button>
                    </>
                  ) : undefined
                }
              />
              <p className="border-t border-border px-4 py-3 text-small text-muted">
                {t('cinemas.count', {
                  cinemas: t('cinemas.cinemas', { count: shown.length }),
                  screens: t('cinemas.screens', {
                    count: shown.reduce((sum, cinema) => sum + cinema.screenCount, 0),
                  }),
                })}
              </p>
            </>
          )}
        </Loaded>
      </section>
      <p className="max-w-[72ch] text-small text-muted">{t('cinemas.note')}</p>

      {cinemas.data && (
        <NewCinemaSheet open={adding} onOpenChange={setAdding} cities={cinemas.data.cities} />
      )}
    </AdminPage>
  );
}

function CinemaTable({
  cinemas,
  empty,
}: {
  cinemas: readonly AdminCinemaSummary[];
  empty: ReactNode | undefined;
}) {
  const { t } = useAdminT();
  return (
    <div className={tableScrollClass}>
      <table className={cx(tableClass, 'min-w-160')}>
        <thead>
          <tr>
            <th scope="col" className={headCellClass}>
              {t('cinemas.col.cinema')}
            </th>
            <th scope="col" className={headCellClass}>
              {t('cinemas.col.city')}
            </th>
            <th scope="col" className={numberHeadClass}>
              {t('cinemas.col.screens')}
            </th>
            <th scope="col" className={headCellClass}>
              {t('cinemas.col.formats')}
            </th>
            <th scope="col" className={numberHeadClass}>
              {t('cinemas.col.preshow')}
            </th>
            <th scope="col" className={numberHeadClass}>
              {t('cinemas.col.cleaning')}
            </th>
            <th scope="col" className={headCellClass}>
              {t('cinemas.col.status')}
            </th>
          </tr>
        </thead>
        <tbody>
          {cinemas.length === 0 && (
            <tr>
              <td colSpan={7} className={cx(cellClass, 'py-8 text-center text-muted')}>
                {empty ?? t('cinemas.empty')}
              </td>
            </tr>
          )}
          {cinemas.map((cinema) => (
            <tr key={cinema.id} className="transition-colors hover:bg-hover">
              <th scope="row" className={cellClass}>
                <Link
                  to={cinema.id}
                  className="group grid gap-0.5 rounded-control outline-offset-4"
                >
                  <span className="font-semibold group-hover:underline group-hover:underline-offset-4">
                    {cinema.name}
                  </span>
                  <span className="text-caption font-normal text-muted">{cinema.address}</span>
                </Link>
              </th>
              <td className={cellClass}>{cinema.city.name}</td>
              <td className={numberCellClass}>{cinema.screenCount}</td>
              <td className={cellClass}>
                <span className="flex flex-wrap gap-1.5">
                  {cinema.formats.map((format) => (
                    <Badge key={format}>{format}</Badge>
                  ))}
                </span>
              </td>
              <td className={numberCellClass}>
                {t('unit.minutes', { count: cinema.preshowMinutes })}
              </td>
              <td className={numberCellClass}>
                {t('unit.minutes', { count: cinema.cleaningMinutes })}
              </td>
              <td className={cellClass}>
                <ActiveStatus active={cinema.isActive} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "Add a cinema": the cinema form in a side panel, then the new cinema's page. */
function NewCinemaSheet({
  open,
  onOpenChange,
  cities,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cities: readonly City[];
}) {
  const { t } = useAdminT();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      variant="panel"
      title={t('cinemas.new.title')}
      description={t('cinemas.new.lead')}
      bare
    >
      {open && (
        <NewCinemaForm
          cities={cities}
          onCancel={() => {
            onOpenChange(false);
          }}
        />
      )}
    </Sheet>
  );
}

function NewCinemaForm({ cities, onCancel }: { cities: readonly City[]; onCancel: () => void }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const alert = useFormAlert();
  const form = useForm(CINEMA_RULES, cinemaValues());
  const [busy, setBusy] = useState(false);
  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(event) => {
        const values = form.submit(event);
        if (!values) return;
        alert.clear();
        setBusy(true);
        apiRequest(createCinema, { body: cinemaInput(values), language: lang })
          .then(
            async (cinema) => {
              await refreshCinemas(queryClient);
              toast(t('cinemas.new.done', { name: cinema.name }), { tone: 'success' });
              void navigate(cinema.id);
            },
            (error: unknown) => {
              alert.show(t(failure(error, {}), { ns: 'translation' }));
            },
          )
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-auto px-6 pt-2 pb-6">
        {alert.node}
        <CinemaFields form={form} cities={cities} />
      </div>
      <div className="flex shrink-0 justify-end gap-3 border-t border-border px-6 py-4">
        <Button variant="secondary" onClick={onCancel}>
          {t('form.cancel')}
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          {t('cinemas.new.submit')}
        </Button>
      </div>
    </form>
  );
}

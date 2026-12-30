import {
  auditEntityTypeSchema,
  idSchema,
  isoDateSchema,
  type AuditEntry,
  type AuditQuery,
} from '@smart-cinema/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { useLocale } from '../../../app/language';
import { cx } from '../../../components/cx';
import { SelectField, TextField } from '../../../components/Field';
import { Icon } from '../../../components/Icon';
import { formatMoment } from '../format';
import { useAdminT } from '../i18n';
import { adminCinemasQuery } from '../queries';
import { useAdminScope } from '../scope';
import { AdminPage } from '../shell/AdminPage';
import { Loaded } from '../shell/Loaded';
import { Pagination } from '../shell/Pagination';
import { cellClass, headCellClass, tableClass, tableScrollClass } from '../shell/table';
import { useMinute } from '../showtimes/clock';
import { auditLogQuery } from './queries';
import { changeRow, describeEntry } from './words';

const TYPES = auditEntityTypeSchema.options;

/**
 * AD-11: every back-office change, newest first: when, who, what and in which cinema, with the
 * fields before and after. Super admins only; nothing here can be changed. The filters and page
 * stay in the address; the cinema is the top bar's.
 */
export function AuditPage() {
  const { t } = useAdminT();
  const lang = useLocale();
  const { cinemaId, setCinemaId } = useAdminScope();
  const [params, setParams] = useSearchParams();
  const actorId = idSchema.safeParse(params.get('person')).data;
  const entityType = auditEntityTypeSchema.safeParse(params.get('type')).data;
  const from = isoDateSchema.safeParse(params.get('from')).data;
  const to = isoDateSchema.safeParse(params.get('to')).data;
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  const query: AuditQuery = {
    page,
    ...(actorId ? { actorId } : {}),
    ...(cinemaId ? { cinemaId } : {}),
    ...(entityType ? { entityType } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
  const log = useQuery({ ...auditLogQuery(lang, query), placeholderData: keepPreviousData });
  const cinemas = useQuery(adminCinemasQuery(lang)).data?.cinemas;
  const actors = log.data?.actors;

  const update = (changes: Record<string, string | undefined>) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        if (!('page' in changes)) next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  const filtered =
    actorId !== undefined || entityType !== undefined || from !== undefined || to !== undefined;
  const backwards = from !== undefined && to !== undefined && from > to;

  return (
    <AdminPage title={t('nav.audit')} lead={t('audit.lead')}>
      <form
        aria-label={t('audit.filters')}
        onSubmit={(event) => {
          event.preventDefault();
        }}
        className="flex flex-wrap items-start gap-4"
      >
        <SelectField
          label={t('audit.person')}
          value={actorId ?? ''}
          onChange={(event) => {
            update({ person: event.target.value || undefined });
          }}
          className="w-full sm:w-52"
        >
          <option value="">{t('audit.everyone')}</option>
          {actors?.map((actor) => (
            <option key={actor.id} value={actor.id}>
              {actor.name}
            </option>
          ))}
          {!actors && actorId && <option value={actorId}>…</option>}
        </SelectField>
        <SelectField
          label={t('topbar.cinema')}
          value={cinemaId ?? ''}
          onChange={(event) => {
            setCinemaId(event.target.value || undefined);
            update({});
          }}
          className="w-full sm:w-52"
        >
          <option value="">{t('topbar.allCinemas')}</option>
          {cinemas?.map((cinema) => (
            <option key={cinema.id} value={cinema.id}>
              {cinema.isActive ? cinema.name : t('topbar.inactive', { name: cinema.name })}
            </option>
          ))}
          {!cinemas && cinemaId && <option value={cinemaId}>…</option>}
        </SelectField>
        <SelectField
          label={t('audit.type')}
          value={entityType ?? ''}
          onChange={(event) => {
            update({ type: event.target.value || undefined });
          }}
          className="w-full sm:w-44"
        >
          <option value="">{t('audit.allTypes')}</option>
          {TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`audit.entity.${type}`)}
            </option>
          ))}
        </SelectField>
        <TextField
          type="date"
          label={t('audit.from')}
          value={from ?? ''}
          max={to}
          onChange={(event) => {
            update({ from: event.currentTarget.value || undefined });
          }}
          className="w-full sm:w-44"
        />
        <TextField
          type="date"
          label={t('audit.to')}
          value={to ?? ''}
          min={from}
          error={backwards ? t('audit.backwards') : undefined}
          onChange={(event) => {
            update({ to: event.currentTarget.value || undefined });
          }}
          className="w-full sm:w-44"
        />
      </form>

      <section
        aria-label={t('audit.entries')}
        className={cx('min-w-0 rounded-card border border-border bg-surface', !log.data && 'p-5')}
      >
        <Loaded query={log}>
          {(data) => (
            <>
              <AuditTable
                entries={data.items}
                empty={filtered || cinemaId ? t('audit.none') : t('audit.empty')}
              />
              <Pagination
                page={data.page}
                pageSize={data.pageSize}
                total={data.total}
                label="audit.range"
                onPage={(next) => {
                  update({ page: String(next) });
                }}
              />
            </>
          )}
        </Loaded>
      </section>
    </AdminPage>
  );
}

function AuditTable({ entries, empty }: { entries: readonly AuditEntry[]; empty: string }) {
  const { t } = useAdminT();
  const lang = useLocale();
  const now = new Date(useMinute());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  // The toggle column shows only when an entry on this page changed fields.
  const toggles = entries.some((entry) => entry.changes.length > 0);
  return (
    <div className={tableScrollClass}>
      <table className={cx(tableClass, 'min-w-180')}>
        <thead>
          <tr>
            {toggles && (
              <th scope="col" className={cx(headCellClass, 'w-12 pe-0')}>
                <span className="sr-only">{t('audit.col.details')}</span>
              </th>
            )}
            <th scope="col" className={headCellClass}>
              {t('audit.col.when')}
            </th>
            <th scope="col" className={headCellClass}>
              {t('audit.col.who')}
            </th>
            <th scope="col" className={headCellClass}>
              {t('audit.col.what')}
            </th>
            <th scope="col" className={headCellClass}>
              {t('audit.col.cinema')}
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.length === 0 && (
            <tr>
              <td
                colSpan={toggles ? 5 : 4}
                className={cx(cellClass, 'py-8 text-center text-muted')}
              >
                {empty}
              </td>
            </tr>
          )}
          {entries.map((entry) => {
            const what = describeEntry(entry, lang, t);
            const expanded = open.has(entry.id);
            return (
              <tr key={entry.id} className={cx('align-top', expanded && 'bg-hover')}>
                {toggles && (
                  <td className={cx(cellClass, 'pe-0 align-top')}>
                    {entry.changes.length > 0 && (
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-label={t(expanded ? 'audit.hide' : 'audit.show', { what })}
                        title={t(expanded ? 'audit.hide' : 'audit.show', { what })}
                        onClick={() => {
                          toggle(entry.id);
                        }}
                        className="-my-2 grid size-10 cursor-pointer place-items-center rounded-control text-muted hover:bg-hover hover:text-text"
                      >
                        <Icon name={expanded ? 'chevron-down' : 'chevron-end'} size={18} />
                      </button>
                    )}
                  </td>
                )}
                <td className={cx(cellClass, 'align-top whitespace-nowrap tabular-nums')}>
                  {formatMoment(entry.createdAt, now, lang, t)}
                </td>
                <td className={cx(cellClass, 'align-top')}>
                  <span className="grid gap-0.5">
                    <span className="font-medium">{entry.actor.name}</span>
                    <span className="text-caption text-muted">{t(`role.${entry.actor.role}`)}</span>
                  </span>
                </td>
                <td className={cx(cellClass, 'align-top')}>
                  <span className="grid gap-0.5">
                    <span className="text-caption text-muted">
                      {t(`audit.entity.${entry.entityType}`)}
                    </span>
                    <span>{what}</span>
                  </span>
                  {expanded && <Changes entry={entry} />}
                </td>
                <td className={cx(cellClass, 'align-top')}>{entry.cinema?.name ?? '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The fields an entry changed, before and after. */
function Changes({ entry }: { entry: AuditEntry }) {
  const { t } = useAdminT();
  const lang = useLocale();
  return (
    <table className="mt-3 w-full border-separate border-spacing-0 overflow-hidden rounded-lg border border-border text-small">
      <thead>
        <tr>
          {(['field', 'before', 'after'] as const).map((column) => (
            <th
              key={column}
              scope="col"
              className="border-b border-border bg-surface px-3 py-2 text-start text-caption font-medium text-muted"
            >
              {t(`audit.col.${column}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entry.changes.map((change, index) => {
          const row = changeRow(change, lang, t);
          const last = index === entry.changes.length - 1;
          const cell = cx(
            'bg-surface px-3 py-2 align-top break-words',
            !last && 'border-b border-border',
          );
          return (
            <tr key={change.field}>
              <th scope="row" className={cx(cell, 'text-start font-medium')}>
                {row.field}
              </th>
              <td className={cx(cell, 'text-muted')}>
                <bdi>{row.before}</bdi>
              </td>
              <td className={cell}>
                <bdi>{row.after}</bdi>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

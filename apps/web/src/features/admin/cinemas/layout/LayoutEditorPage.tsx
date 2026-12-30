import { saveScreenLayout, tunisToday, type ScreenLayout } from '@smart-cinema/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useParams } from 'react-router';

import { useLocale } from '../../../../app/language';
import { Alert } from '../../../../components/Alert';
import { Button } from '../../../../components/Button';
import { buttonClass } from '../../../../components/buttonClass';
import { cx } from '../../../../components/cx';
import { ConfirmDialog } from '../../../../components/Dialog';
import { Icon, type IconName } from '../../../../components/Icon';
import { SegmentedControl } from '../../../../components/SegmentedControl';
import { apiRequest } from '../../../../lib/api';
import { formatDay, formatNumber } from '../../../../lib/format';
import { failure } from '../../../auth/useFormAlert';
import { isNotFound } from '../../../browse/notFound';
import { useAdminT } from '../../i18n';
import { useAdminPath } from '../../paths';
import { useAdminScope } from '../../scope';
import { AdminNotice } from '../../shell/AdminNotice';
import { AdminPage } from '../../shell/AdminPage';
import { Loaded } from '../../shell/Loaded';
import { Panel } from '../../shell/Panel';
import { refreshCinemas, screenLayoutQuery } from '../queries';
import {
  addColumn,
  addRow,
  canAddColumn,
  canAddRow,
  countsOf,
  draftFromLayout,
  draftProblems,
  layoutBody,
  sameSeats,
  TOOLS,
  type Draft,
  type DraftProblem,
  type Tool,
} from './draft';
import { LayoutGrid } from './LayoutGrid';
import { LayoutPreview } from './LayoutPreview';

const TOOL_ICONS: Record<Tool, IconName> = {
  standard: 'seat',
  couple: 'seat-couple',
  eraser: 'eraser',
  label: 'row-label',
};

interface Saved {
  version: number;
  /** Upcoming showtimes that keep an earlier version. */
  keep: number;
}

/** AD-03: the seat layout editor of one screen. */
export function LayoutEditorPage() {
  const { screenId = '' } = useParams();
  const { t } = useAdminT();
  const path = useAdminPath();
  const { isSuper } = useAdminScope();
  const layout = useQuery(screenLayoutQuery(screenId));
  const [saved, setSaved] = useState<Saved | null>(null);

  if (isNotFound(layout.error)) {
    return (
      <AdminNotice
        icon="screen"
        title={t('layout.notFound')}
        action={
          <Link
            to={isSuper ? path('cinemas') : path()}
            className={buttonClass({ variant: 'secondary' })}
          >
            {t(isSuper ? 'cinema.toCinemas' : 'gate.toDashboard')}
          </Link>
        }
      >
        {t('layout.notFoundBody')}
      </AdminNotice>
    );
  }
  if (!layout.data) {
    return (
      <AdminPage title={t('layout.titlePlain')}>
        <Loaded query={layout}>{() => null}</Loaded>
      </AdminPage>
    );
  }
  return (
    <LayoutEditor
      key={`${layout.data.screen.id}-${String(layout.data.version)}`}
      layout={layout.data}
      saved={saved?.version === layout.data.version ? saved : null}
      onSaved={setSaved}
    />
  );
}

function LayoutEditor({
  layout,
  saved,
  onSaved,
}: {
  layout: ScreenLayout;
  saved: Saved | null;
  onSaved: (saved: Saved) => void;
}) {
  const { t } = useAdminT();
  const path = useAdminPath();
  const queryClient = useQueryClient();
  const { isSuper } = useAdminScope();
  const [initial] = useState(() => draftFromLayout(layout));
  const [draft, setDraft] = useState(initial);
  const [tool, setTool] = useState<Tool>('standard');
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problemsRef = useRef<HTMLDivElement>(null);

  const dirty = !sameSeats(draft, initial);
  const problems = draftProblems(draft);
  // "Place a seat" waits for a save; typed labels and numbers are checked as they change.
  const shown = problems.filter((problem) => tried || problem.code !== 'empty');
  const blocker = useBlocker(dirty && !busy);
  useLeaveWarning(dirty);

  const { screen } = layout;
  const cinemaPath = path(`cinemas/${screen.cinema.id}`);
  const save = () => {
    setTried(true);
    if (problems.length) {
      requestAnimationFrame(() => problemsRef.current?.focus());
      return;
    }
    setError(null);
    setBusy(true);
    apiRequest(saveScreenLayout, { params: { id: screen.id }, body: layoutBody(draft) })
      .then(
        async (next) => {
          const keep = next.versions
            .filter((version) => version.version !== next.version)
            .reduce((sum, version) => sum + version.upcomingShowtimes, 0);
          onSaved({ version: next.version, keep });
          queryClient.setQueryData(screenLayoutQuery(screen.id).queryKey, next);
          await refreshCinemas(queryClient);
        },
        (failed: unknown) => {
          setError(t(failure(failed, {}), { ns: 'translation' }));
        },
      )
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <AdminPage
      title={t('layout.title', { screen: screen.name })}
      lead={
        layout.version === 0
          ? t('layout.leadFirst', { screen: screen.name })
          : t('layout.lead', { version: layout.version })
      }
      breadcrumb={[
        ...(isSuper
          ? [
              { label: t('nav.cinemas'), to: path('cinemas') },
              { label: screen.cinema.name, to: cinemaPath },
            ]
          : [{ label: t('nav.screens'), to: cinemaPath }]),
        { label: screen.name },
        { label: t('layout.titlePlain') },
      ]}
      actions={
        <>
          <SegmentedControl
            label={t('layout.view')}
            value={view}
            onValueChange={setView}
            items={[
              { value: 'edit', label: t('layout.edit') },
              { value: 'preview', label: t('layout.preview') },
            ]}
          />
          <Button variant="primary" onClick={save} loading={busy} disabled={!dirty}>
            {t('layout.save')}
          </Button>
        </>
      }
    >
      {saved && !dirty && (
        <Alert tone="success" role="status">
          {t('layout.saved', { version: saved.version, screen: screen.name })}
          {saved.keep > 0 && ` ${t('layout.savedKeep', { count: saved.keep })}`}
        </Alert>
      )}
      {error && (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      )}
      {shown.length > 0 && (
        <div ref={problemsRef} tabIndex={-1} className="outline-none">
          <Alert tone="warning" role={tried ? 'alert' : 'status'}>
            <ul className="grid gap-1">
              {[...new Set(shown.map((problem) => problemText(t, problem)))].map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </Alert>
        </div>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section
          aria-label={t('layout.layout')}
          className="grid min-w-0 gap-4 rounded-card border border-border bg-surface p-5"
        >
          {view === 'edit' ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  label={t('layout.tool')}
                  value={tool}
                  onValueChange={setTool}
                  className="flex-wrap"
                  items={TOOLS.map((value) => ({
                    value,
                    label: (
                      <span className="inline-flex items-center gap-2">
                        <Icon name={TOOL_ICONS[value]} size={18} />
                        {t(`layout.tools.${value}`)}
                      </span>
                    ),
                  }))}
                />
                <span className="flex flex-wrap gap-2 sm:ms-auto">
                  <GrowButton
                    label={t('layout.addRow')}
                    enabled={canAddRow(draft)}
                    onClick={() => {
                      setDraft(addRow);
                    }}
                  />
                  <GrowButton
                    label={t('layout.addColumn')}
                    enabled={canAddColumn(draft)}
                    onClick={() => {
                      setDraft(addColumn);
                    }}
                  />
                </span>
              </div>
              <p className="text-caption text-muted">{t(`layout.hint.${tool}`)}</p>
              <LayoutGrid
                draft={draft}
                tool={tool}
                problemKeys={
                  new Set(shown.flatMap((problem) => ('key' in problem ? [problem.key] : [])))
                }
                problemRows={
                  new Set(
                    shown.flatMap((problem) => (problem.code === 'label' ? [problem.gridRow] : [])),
                  )
                }
                onChange={setDraft}
              />
            </>
          ) : (
            <LayoutPreview draft={draft} />
          )}
          <Legend editing={view === 'edit'} />
        </section>
        <aside className="grid items-start gap-6 sm:grid-cols-2 xl:grid-cols-1">
          <Capacity draft={draft} layout={layout} dirty={dirty} />
          <Versions layout={layout} />
        </aside>
      </div>
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title={t('layout.leaveTitle')}
        description={t('layout.leaveBody')}
        icon="alert"
        tone="warning"
        cancelLabel={t('layout.stay')}
        onCancel={() => {
          blocker.reset?.();
        }}
        confirmLabel={t('layout.leave')}
        destructive
        onConfirm={() => {
          blocker.proceed?.();
        }}
      />
    </AdminPage>
  );
}

/** The browser asks before closing the tab on unsaved changes. */
function useLeaveWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty]);
}

function problemText(
  t: (key: string, options: Record<string, unknown>) => string,
  problem: DraftProblem,
): string {
  switch (problem.code) {
    case 'empty':
      return t('layout.problem.empty', {});
    case 'label':
      return t('layout.problem.label', { row: problem.gridRow + 1 });
    case 'number':
      return t('layout.problem.number', {});
    case 'duplicate':
      return t('layout.problem.duplicate', { seat: problem.seat });
    case 'overlap':
      return t('layout.problem.overlap', {});
  }
}

function GrowButton({
  label,
  enabled,
  onClick,
}: {
  label: string;
  enabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={!enabled}
      onClick={onClick}
      className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-dashed border-border-strong px-3.5 text-small hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Icon name="plus" size={16} />
      {label}
    </button>
  );
}

function Legend({ editing }: { editing: boolean }) {
  const { t } = useAdminT();
  const swatch = 'inline-block h-4.5 rounded-[5px_5px_3px_3px]';
  return (
    <ul
      aria-label={t('layout.legend.label')}
      className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-3 text-caption text-muted"
    >
      <li className="inline-flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cx(swatch, 'w-4.5 border-[1.5px] border-seat-available')}
        />
        {t('layout.legend.standard')}
      </li>
      <li className="inline-flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cx(
            swatch,
            'w-10 border-[1.5px]',
            editing ? 'border-link' : 'border-seat-available',
          )}
        />
        {t('layout.legend.couple')}
      </li>
      {editing && (
        <li className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className={cx(swatch, 'w-4.5 border border-dashed border-border-strong')}
          />
          {t('layout.legend.empty')}
        </li>
      )}
    </ul>
  );
}

function Capacity({
  draft,
  layout,
  dirty,
}: {
  draft: Draft;
  layout: ScreenLayout;
  dirty: boolean;
}) {
  const { t } = useAdminT();
  const lang = useLocale();
  const counts = countsOf(draft);
  const savedCapacity = layout.versions.find((v) => v.version === layout.version)?.capacity;
  const rows: [string, number][] = [
    [t('layout.standard'), counts.standard],
    [t('layout.couple'), counts.couple],
    [t('layout.usedRows'), counts.rowsWithSeats],
  ];
  return (
    <Panel title={t('layout.capacity')}>
      <p
        aria-live="polite"
        className="font-heading text-[2.5rem] leading-11 font-semibold tabular-nums"
      >
        {formatNumber(counts.capacity, lang)}{' '}
        <span className="text-body font-medium text-muted">
          {t('layout.people', { count: counts.capacity })}
        </span>
      </p>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-small">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-end tabular-nums">{formatNumber(value, lang)}</dd>
          </div>
        ))}
      </dl>
      {dirty && (
        <p className="mt-3 flex gap-2 text-caption text-warning">
          <Icon name="alert" size={16} className="shrink-0" />
          {savedCapacity === undefined
            ? t('layout.unsavedFirst')
            : t('layout.unsaved', { version: layout.version, count: savedCapacity })}
        </p>
      )}
    </Panel>
  );
}

function Versions({ layout }: { layout: ScreenLayout }) {
  const { t } = useAdminT();
  const lang = useLocale();
  return (
    <Panel title={t('layout.versions')}>
      {layout.versions.length === 0 ? (
        <p className="text-small text-muted">{t('layout.noVersions')}</p>
      ) : (
        <ol className="grid gap-3 text-small">
          {layout.versions.map((version) => {
            const current = version.version === layout.version;
            const detail = [
              formatDay(tunisToday(new Date(version.savedAt)), lang, {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }),
              version.savedBy,
              t('cinema.people', { count: version.capacity }),
              current
                ? t('layout.usage.current')
                : version.upcomingShowtimes > 0
                  ? t('layout.usage.upcoming', { count: version.upcomingShowtimes })
                  : t('layout.usage.none'),
            ].filter(Boolean);
            return (
              <li key={version.version} className="grid">
                <span className="font-semibold">
                  {t(current ? 'layout.versionCurrent' : 'layout.version', {
                    version: version.version,
                  })}
                </span>
                <span className="text-caption text-muted">{detail.join(' · ')}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

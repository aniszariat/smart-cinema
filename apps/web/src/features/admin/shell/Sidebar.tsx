import { isRtl } from '@smart-cinema/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { Link, useLocation } from 'react-router';

import { useLocale } from '../../../app/language';
import { cx } from '../../../components/cx';
import { Icon } from '../../../components/Icon';
import { LogoMark } from '../../../components/Logo';
import { Tooltip } from '../../../components/Tooltip';
import { formatNumber } from '../../../lib/format';
import { useAdminT } from '../i18n';
import { navGroups, type NavItem } from '../navigation';
import { newFeedbackQuery } from '../queries';
import { useAdminScope } from '../scope';

interface SidebarProps {
  /** Icons only, each with its name in a tooltip (from 1024 px, when the user collapses it). */
  collapsed?: boolean;
  /** Shows the collapse button (the wide layout's sidebar, not the drawer on tablets). */
  onToggle?: () => void;
  /** Closes the drawer after a link is followed. */
  onNavigate?: () => void;
}

const rowClass =
  'flex min-h-11 items-center gap-3 rounded-control px-3 text-small font-medium no-underline';

/** The back office's menu (the approved D3 sidebar): groups by role, the scanner and collapsing. */
export function Sidebar({ collapsed = false, onToggle, onNavigate }: SidebarProps) {
  const { t } = useAdminT();
  const lang = useLocale();
  const { role, user, cinemaId } = useAdminScope();
  const location = useLocation();
  const base = `/${lang}/admin`;
  const newFeedback = useQuery(newFeedbackQuery(lang, cinemaId)).data ?? 0;
  const tooltipSide = isRtl(lang) ? 'left' : 'right';

  /**
   * The item for the page shown: its own address and the pages under it, and for a few items the
   * pages under another address too (a cinema's layout editor). The dashboard matches only itself.
   */
  const isActive = (item: NavItem) => {
    const own = item.path ? `${base}/${item.path}` : base;
    const path = location.pathname.replace(/\/$/, '');
    if (path === own) return true;
    if (item.end) return false;
    return [own, ...(item.alsoActive ?? []).map((p) => `${base}/${p}`)].some((prefix) =>
      path.startsWith(`${prefix}/`),
    );
  };

  const withTooltip = (label: string, node: ReactElement) =>
    collapsed ? (
      <Tooltip content={label} side={tooltipSide}>
        {node}
      </Tooltip>
    ) : (
      node
    );

  return (
    <nav
      aria-label={t('nav.label')}
      className={cx(
        'flex min-h-full flex-col gap-5 pt-4 pb-5',
        collapsed ? 'items-center px-2' : 'px-3',
      )}
    >
      <Link
        to={base}
        onClick={onNavigate}
        aria-label={`${t('app.name', { ns: 'translation' })}, ${t('backOffice')}`}
        className={cx('flex items-center gap-2.5 text-text no-underline', !collapsed && 'px-2')}
      >
        <LogoMark size={32} />
        {!collapsed && (
          <span className="grid" aria-hidden="true">
            <span dir="ltr" className="font-brand text-[1.25rem] leading-6 font-medium">
              Smart <span className="text-brand">Cinema</span>
            </span>
            <span className="text-caption text-muted">{t('backOffice')}</span>
          </span>
        )}
      </Link>

      <div className={cx('flex flex-1 flex-col gap-4', collapsed && 'items-center')}>
        {navGroups(role, user.cinema?.id ?? null).map((group) => (
          <div
            key={group.label}
            role="group"
            aria-label={t(group.label)}
            className={cx('grid gap-0.5', collapsed && 'justify-items-center')}
          >
            {collapsed ? (
              <span aria-hidden="true" className="mb-1 h-px w-8 bg-border" />
            ) : (
              <span
                aria-hidden="true"
                className="px-3 pb-1.5 text-caption font-medium tracking-[0.04em] text-muted"
              >
                {t(group.label)}
              </span>
            )}
            {group.items.map((item) => {
              const label = t(item.label);
              const badge = item.section === 'feedback' && newFeedback > 0 ? newFeedback : 0;
              const accessibleName = badge
                ? `${label}, ${t('nav.newFeedback', { count: badge })}`
                : label;
              return (
                <div key={item.section}>
                  {withTooltip(
                    label,
                    <Link
                      to={item.path ? `${base}/${item.path}` : base}
                      onClick={onNavigate}
                      aria-label={collapsed || badge ? accessibleName : undefined}
                      aria-current={isActive(item) ? 'page' : undefined}
                      className={cx(
                        rowClass,
                        'group relative',
                        collapsed && 'size-11 justify-center px-0',
                        isActive(item)
                          ? 'bg-surface-raised font-semibold text-text'
                          : 'text-muted hover:bg-hover hover:text-text',
                      )}
                    >
                      <Icon
                        name={item.icon}
                        size={20}
                        className="text-muted group-aria-[current=page]:text-brand"
                      />
                      {!collapsed && <span className="flex-1">{label}</span>}
                      {badge > 0 &&
                        (collapsed ? (
                          <span
                            aria-hidden="true"
                            className="absolute end-1.5 top-1.5 size-2.5 rounded-full bg-primary ring-2 ring-surface"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="num min-w-6 rounded-full bg-primary px-2 py-0.5 text-center text-caption font-semibold text-white"
                          >
                            {formatNumber(badge, lang)}
                          </span>
                        ))}
                    </Link>,
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div
        className={cx(
          'grid gap-0.5 border-t border-border pt-4',
          collapsed ? 'w-full justify-items-center' : '',
        )}
      >
        {withTooltip(
          t('nav.scanner'),
          <Link
            to={`/${lang}/staff/scan`}
            onClick={onNavigate}
            aria-label={collapsed ? t('nav.scanner') : undefined}
            className={cx(
              rowClass,
              'text-muted hover:bg-hover hover:text-text',
              collapsed && 'size-11 justify-center px-0',
            )}
          >
            <Icon name="qr" size={20} />
            {!collapsed && <span>{t('nav.scanner')}</span>}
          </Link>,
        )}
        {onToggle &&
          withTooltip(
            t('nav.expand'),
            <button
              type="button"
              onClick={onToggle}
              aria-label={collapsed ? t('nav.expand') : undefined}
              aria-expanded={!collapsed}
              className={cx(
                rowClass,
                'cursor-pointer text-start text-muted hover:bg-hover hover:text-text',
                collapsed && 'size-11 justify-center px-0',
              )}
            >
              {/* Collapsed, the arrow turns to point the way the menu opens. */}
              <span className={cx('inline-flex', collapsed && '-scale-x-100')}>
                <Icon name="sidebar-collapse" size={20} />
              </span>
              {!collapsed && <span>{t('nav.collapse')}</span>}
            </button>,
          )}
      </div>
    </nav>
  );
}

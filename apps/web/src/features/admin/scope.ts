import type { Me } from '@smart-cinema/shared';
import { createContext, use } from 'react';

export type BackOfficeRole = 'super_admin' | 'cinema_manager';

export interface AdminScope {
  user: Me;
  role: BackOfficeRole;
  isSuper: boolean;
  /**
   * The cinema the pages show: always the manager's own; for a super admin, the cinema picked in
   * the top bar, or undefined for every cinema.
   */
  cinemaId: string | undefined;
  /** Super admins only: picks the cinema (undefined for every cinema). */
  setCinemaId: (cinemaId: string | undefined) => void;
}

export const AdminScopeContext = createContext<AdminScope | null>(null);

export function useAdminScope(): AdminScope {
  const scope = use(AdminScopeContext);
  if (!scope) throw new Error('useAdminScope needs the back-office layout');
  return scope;
}

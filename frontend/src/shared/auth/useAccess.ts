import { useRoles } from '../api/hooks';
import type { ScopeType } from '../api/types';
import { can, canAt, canGlobally, filterVisible, isSystemAdmin, previewSubject, writesIn, type AccessSubject } from './access';
import { useAuthStore } from './store';

const EMPTY: AccessSubject = { roles: [], grants: [] };

/**
 * Permission checks for the current user (mirrors backend ScopeGuard). While a SYSTEM_ADMIN previews a role
 * ("View as"), checks use that role's permissions on the chosen site; `realIsSystemAdmin` keeps describing the account.
 */
export const useAccess = () => {
  const user = useAuthStore((state) => state.user);
  const viewAs = useAuthStore((state) => state.viewAs);
  const real: AccessSubject = user ? { roles: user.roleClaims ?? [], grants: user.grants ?? [] } : EMPTY;
  const realIsSystemAdmin = isSystemAdmin(real);
  const previewing = realIsSystemAdmin && viewAs !== null;
  const roles = useRoles(previewing);
  const role = previewing ? roles.data?.find((r) => r.code === viewAs.role) : undefined;
  const subject = previewing && viewAs ? previewSubject(viewAs, role?.permissions ?? [], role?.allowedScopeTypes ?? []) : real;
  return {
    subject,
    realIsSystemAdmin,
    viewAs: previewing ? viewAs : null,
    loading: previewing && roles.isLoading,
    isSystemAdmin: isSystemAdmin(subject),
    can: (perm: string) => can(subject, perm),
    canAt: (perm: string, scopeType: ScopeType, scopeId: string) => canAt(subject, perm, scopeType, scopeId),
    canGlobally: (perm: string) => canGlobally(subject, perm),
    writesIn: (module: string) => writesIn(subject, module),
    visible: <T extends { id: string }>(list: T[], perm: string, scopeType: ScopeType) => filterVisible(subject, list, perm, scopeType),
  };
};

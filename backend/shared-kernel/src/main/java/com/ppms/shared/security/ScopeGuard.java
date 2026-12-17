package com.ppms.shared.security;

import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.exception.ForbiddenScopeException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Authorisation checks used from {@code @PreAuthorize("@scope....")} and services.
 * <p>
 * Permission rules: a GLOBAL SYSTEM_ADMIN may do everything; a GLOBAL MANAGER may perform every {@code *:read};
 * everyone else needs the permission in a {@link PermissionGrant} (JWT {@code grants} claim) that covers the
 * requested scope: a GLOBAL grant covers every site, a site grant only that site.
 */
@Component("scope")
public class ScopeGuard {

    public static final String SYSTEM_ADMIN = Roles.SYSTEM_ADMIN;

    public boolean isSystemAdmin() {
        return isSystemAdmin(getPrincipal());
    }

    // ------------------------------------------------------------------ permissions

    /** The permission is held in at least one scope (module-level gate; lists then filter by {@link #sites}). */
    public boolean can(String perm) {
        UserPrincipal p = getPrincipal();
        return bypass(p, perm) || p.getGrants().stream().anyMatch(g -> g.grants(perm));
    }

    /** Any of the permissions is held in at least one scope. */
    public boolean canAny(String... perms) {
        for (String perm : perms) {
            if (can(perm)) {
                return true;
            }
        }
        return false;
    }

    /** The permission is held for this exact site (or globally). */
    public boolean canAt(String perm, ScopeType scopeType, UUID scopeId) {
        UserPrincipal p = getPrincipal();
        return bypass(p, perm) || p.getGrants().stream().anyMatch(g -> g.grants(perm) && g.covers(scopeType, scopeId));
    }

    /** SpEL-friendly overload: {@code @scope.canAt('farm:house:write', 'FARM', #farmId)}. */
    public boolean canAt(String perm, String scopeType, UUID scopeId) {
        return canAt(perm, ScopeType.valueOf(scopeType), scopeId);
    }

    /** The permission is held company-wide (e.g. registering a new site, administration). */
    public boolean canGlobally(String perm) {
        UserPrincipal p = getPrincipal();
        return bypass(p, perm) || p.getGrants().stream()
                .anyMatch(g -> g.scopeType() == ScopeType.GLOBAL && g.grants(perm));
    }

    public boolean canAnyGlobally(String... perms) {
        for (String perm : perms) {
            if (canGlobally(perm)) {
                return true;
            }
        }
        return false;
    }

    public void requireAt(String perm, ScopeType scopeType, UUID scopeId) {
        if (!canAt(perm, scopeType, scopeId)) {
            throw new ForbiddenScopeException("Missing permission " + perm + " for " + scopeType + "/" + scopeId);
        }
    }

    /** The sites of {@code scopeType} on which the caller holds {@code perm}, used to filter list results. */
    public SiteFilter sites(String perm, ScopeType scopeType) {
        UserPrincipal p = getPrincipal();
        if (bypass(p, perm) || p.getGrants().stream().anyMatch(g -> g.scopeType() == ScopeType.GLOBAL && g.grants(perm))) {
            return SiteFilter.ALL;
        }
        Set<UUID> ids = p.getGrants().stream()
                .filter(g -> g.scopeType() == scopeType && g.scopeId() != null && g.grants(perm))
                .map(PermissionGrant::scopeId)
                .collect(Collectors.toSet());
        return new SiteFilter(false, ids);
    }

    /** Any permission of the module ({@code farm}, {@code admin}, ...) in any scope: class-level safety net for controllers. */
    public boolean hasModule(String module) {
        UserPrincipal p = getPrincipal();
        String prefix = module + ":";
        return isSystemAdmin(p) || isGlobalManager(p) || p.getGrants().stream()
                .flatMap(g -> g.perms().stream())
                .anyMatch(k -> k.equals(PermissionGrant.ALL) || k.startsWith(prefix));
    }

    // ------------------------------------------------------------------ role checks (legacy)

    /**
     * Module-level read gate: SYSTEM_ADMIN, the read-only MANAGER role, or any of the
     * given module roles (in any scope). Scope-specific checks belong in the services.
     */
    public boolean canRead(String... roles) {
        UserPrincipal p = getPrincipal();
        return isSystemAdmin(p) || hasAnyRole(p, Roles.MANAGER) || hasAnyRole(p, roles);
    }

    /** Module-level write gate: SYSTEM_ADMIN or any of the given module roles (in any scope). */
    public boolean canWrite(String... roles) {
        UserPrincipal p = getPrincipal();
        return isSystemAdmin(p) || hasAnyRole(p, roles);
    }

    /**
     * Whether the caller may manage configuration for the given scope: SYSTEM_ADMIN for
     * anything, otherwise a role held in exactly that scope (e.g. FARM_MANAGER for FARM/{id}).
     * GLOBAL scope is reserved for SYSTEM_ADMIN.
     */
    public boolean canManageScope(ScopeType scopeType, UUID scopeId) {
        UserPrincipal p = getPrincipal();
        if (isSystemAdmin(p)) {
            return true;
        }
        if (scopeType == null || scopeType == ScopeType.GLOBAL) {
            return false;
        }
        return p.getRoles().stream().anyMatch(r -> !Roles.MANAGER.equals(r.role())
                && scopeType.equals(r.scopeType())
                && (r.scopeId() == null || r.scopeId().equals(scopeId)));
    }

    public boolean has(String role, ScopeType scopeType, UUID scopeId) {
        UserPrincipal p = getPrincipal();
        return isSystemAdmin(p) || p.getRoles().stream()
                .anyMatch(r -> r.role().equals(role)
                        && r.scopeType().equals(scopeType)
                        && (scopeId == null || scopeId.equals(r.scopeId())));
    }

    public boolean anyRoleIn(ScopeType scopeType, UUID scopeId, String... roles) {
        UserPrincipal p = getPrincipal();
        Set<String> set = Set.of(roles);
        return isSystemAdmin(p) || p.getRoles().stream()
                .anyMatch(r -> set.contains(r.role())
                        && r.scopeType().equals(scopeType)
                        && (scopeId == null || scopeId.equals(r.scopeId())));
    }

    public boolean hasPerm(String perm, ScopeType scopeType, UUID scopeId) {
        return canAt(perm, scopeType, scopeId);
    }

    public void require(String role, ScopeType scopeType, UUID scopeId) {
        if (!has(role, scopeType, scopeId)) {
            throw new ForbiddenScopeException("Required role " + role + " for scope " + scopeType + "/" + scopeId);
        }
    }

    // ------------------------------------------------------------------ helpers

    private static boolean bypass(UserPrincipal p, String perm) {
        return isSystemAdmin(p) || (isGlobalManager(p) && Permissions.isRead(perm));
    }

    private static boolean hasAnyRole(UserPrincipal p, String... roles) {
        Set<String> set = Set.of(roles);
        return p.getRoles().stream().anyMatch(r -> set.contains(r.role()));
    }

    private static boolean isSystemAdmin(UserPrincipal p) {
        return p.getRoles().stream()
                .anyMatch(r -> SYSTEM_ADMIN.equals(r.role()) && ScopeType.GLOBAL.equals(r.scopeType()));
    }

    private static boolean isGlobalManager(UserPrincipal p) {
        return p.getRoles().stream()
                .anyMatch(r -> Roles.MANAGER.equals(r.role()) && ScopeType.GLOBAL.equals(r.scopeType()));
    }

    private UserPrincipal getPrincipal() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof UserPrincipal p)) {
            throw new ForbiddenScopeException("Not authenticated");
        }
        return p;
    }
}

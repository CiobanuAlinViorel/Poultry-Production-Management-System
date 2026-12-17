package com.ppms.shared.security;

import com.ppms.shared.domain.ScopeType;

import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Permissions a user holds in one scope (JWT {@code grants} claim). A GLOBAL grant applies to every site;
 * a site grant only to its {@code scopeId}. {@link #ALL} is the wildcard issued to SYSTEM_ADMIN.
 */
public record PermissionGrant(ScopeType scopeType, UUID scopeId, Set<String> perms) {

    public static final String ALL = "*";

    public PermissionGrant {
        perms = perms != null ? Set.copyOf(perms) : Set.of();
    }

    public boolean grants(String perm) {
        return perms.contains(ALL) || perms.contains(perm);
    }

    public boolean covers(ScopeType type, UUID id) {
        return scopeType == ScopeType.GLOBAL || (scopeType == type && Objects.equals(scopeId, id));
    }
}

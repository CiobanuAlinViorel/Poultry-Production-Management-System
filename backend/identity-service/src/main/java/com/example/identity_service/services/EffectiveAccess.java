package com.example.identity_service.services;

import com.ppms.shared.security.PermissionGrant;
import com.ppms.shared.security.RoleClaim;

import java.util.List;
import java.util.Set;

public record EffectiveAccess(
        List<RoleClaim> roles,
        Set<String> perms,
        List<PermissionGrant> grants
) {
    public EffectiveAccess {
        roles = roles != null ? roles : List.of();
        perms = perms != null ? perms : Set.of();
        grants = grants != null ? grants : List.of();
    }
}

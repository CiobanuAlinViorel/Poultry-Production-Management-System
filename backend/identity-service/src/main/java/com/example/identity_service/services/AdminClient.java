package com.example.identity_service.services;

import com.ppms.shared.domain.ScopeType;

import java.util.Set;
import java.util.UUID;

public interface AdminClient {
    EffectiveAccess getEffectiveAccess(UUID userId);

    /** Users with an active role assignment matching every non-null criterion (all users with any role when all are null). */
    Set<UUID> findUserIds(String roleCode, ScopeType scopeType, UUID scopeId, String county);
}

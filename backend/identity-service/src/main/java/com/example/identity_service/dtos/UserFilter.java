package com.example.identity_service.dtos;

import com.example.identity_service.domain.UserStatus;
import com.ppms.shared.domain.ScopeType;

import java.util.UUID;

/** User list filters; role/scope/site/county criteria are resolved by admin-service (role assignments live there). */
public record UserFilter(UserStatus status, String q, String roleCode, ScopeType scopeType, UUID scopeId,
                         String county, boolean withoutRoles) {

    public boolean hasAccessCriteria() {
        return notBlank(roleCode) || scopeType != null || scopeId != null || notBlank(county);
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }
}

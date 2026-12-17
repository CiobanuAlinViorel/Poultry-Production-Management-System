package com.ppms.admin.service;

import com.ppms.admin.domain.Permission;
import com.ppms.admin.domain.RolePermission;
import com.ppms.admin.domain.UserRoleAssignment;
import com.ppms.admin.repositories.PermissionRepository;
import com.ppms.admin.repositories.RolePermissionRepository;
import com.ppms.admin.repositories.UserRoleAssignmentRepository;
import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.security.PermissionGrant;
import com.ppms.shared.security.RoleClaim;
import com.ppms.shared.security.Roles;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Access minted into the JWT at login/refresh: role claims plus one permission grant per scope
 * (union of the permissions of every role the user holds in that scope).
 */
@Service
@RequiredArgsConstructor
public class EffectiveAccessService {

    private final UserRoleAssignmentRepository assignmentRepository;
    private final RolePermissionRepository rolePermissionRepository;
    private final PermissionRepository permissionRepository;

    @Transactional(readOnly = true)
    public EffectiveAccess compute(UUID userId) {
        Instant now = Instant.now();
        List<UserRoleAssignment> active = assignmentRepository.findByUserId(userId).stream()
                .filter(a -> a.isActive(now) && a.getRole().isActive())
                .toList();
        List<RoleClaim> roles = active.stream()
                .map(a -> new RoleClaim(a.getRole().getCode(), a.getScopeType(), a.getScopeId()))
                .distinct()
                .toList();

        boolean systemAdmin = roles.stream()
                .anyMatch(r -> Roles.SYSTEM_ADMIN.equals(r.role()) && r.scopeType() == ScopeType.GLOBAL);
        if (systemAdmin) {
            Set<String> all = permissionRepository.findAll().stream().map(Permission::getKey)
                    .collect(Collectors.toCollection(TreeSet::new));
            return new EffectiveAccess(roles, all, List.of(new PermissionGrant(ScopeType.GLOBAL, null, Set.of(PermissionGrant.ALL))));
        }

        Set<UUID> roleIds = active.stream().map(a -> a.getRole().getId()).collect(Collectors.toSet());
        Map<UUID, Set<String>> permsByRole = roleIds.isEmpty() ? Map.of()
                : rolePermissionRepository.findByRoleIdIn(roleIds).stream()
                .collect(Collectors.groupingBy(RolePermission::getRoleId,
                        Collectors.mapping(rp -> rp.getPermission().getKey(), Collectors.toSet())));

        Map<Scope, Set<String>> byScope = new LinkedHashMap<>();
        for (UserRoleAssignment a : active) {
            Set<String> perms = permsByRole.getOrDefault(a.getRole().getId(), Set.of());
            if (!perms.isEmpty()) {
                byScope.computeIfAbsent(new Scope(a.getScopeType(), a.getScopeId()), k -> new TreeSet<>()).addAll(perms);
            }
        }
        List<PermissionGrant> grants = byScope.entrySet().stream()
                .map(e -> new PermissionGrant(e.getKey().type(), e.getKey().id(), e.getValue()))
                .toList();
        Set<String> perms = grants.stream().flatMap(g -> g.perms().stream())
                .collect(Collectors.toCollection(TreeSet::new));
        return new EffectiveAccess(roles, perms, grants);
    }

    private record Scope(ScopeType type, UUID id) {
    }

    public record EffectiveAccess(List<RoleClaim> roles, Set<String> perms, List<PermissionGrant> grants) {
    }
}

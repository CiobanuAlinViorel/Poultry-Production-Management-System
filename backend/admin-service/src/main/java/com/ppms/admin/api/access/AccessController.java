package com.ppms.admin.api.access;

import com.ppms.admin.api.access.AccessDtos.*;
import com.ppms.admin.service.AccessService;
import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.security.CurrentUser;
import com.ppms.shared.security.UserPrincipal;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Access model administration: roles, permissions, user role assignments. Guarded by admin:role / admin:assignment permissions. */
@PreAuthorize("@scope.hasModule('admin')")
@RestController
@RequestMapping("/api/v1/access")
@RequiredArgsConstructor
public class AccessController {

    private final AccessService accessService;

    @PreAuthorize("@scope.canAnyGlobally('admin:role:read', 'admin:assignment:read', 'admin:user:read')")
    @GetMapping("/roles")
    public List<RoleDto> roles() { return accessService.listRoles(); }

    @PreAuthorize("@scope.canAnyGlobally('admin:role:read', 'admin:assignment:read')")
    @GetMapping("/roles/{id}")
    public RoleDto role(@PathVariable UUID id) { return accessService.getRole(id); }

    @PreAuthorize("@scope.canGlobally('admin:role:write')")
    @PostMapping("/roles")
    @ResponseStatus(HttpStatus.CREATED)
    public RoleDto createRole(@Valid @RequestBody RoleRequest request) { return accessService.createRole(request); }

    @PreAuthorize("@scope.canGlobally('admin:role:write')")
    @PutMapping("/roles/{id}")
    public RoleDto updateRole(@PathVariable UUID id, @Valid @RequestBody RoleRequest request) {
        return accessService.updateRole(id, request);
    }

    @PreAuthorize("@scope.canGlobally('admin:role:write')")
    @PutMapping("/roles/{id}/permissions")
    public RoleDto setRolePermissions(@PathVariable UUID id, @Valid @RequestBody RolePermissionsRequest request) {
        return accessService.setRolePermissions(id, request.permissions());
    }

    @PreAuthorize("@scope.canGlobally('admin:role:read')")
    @GetMapping("/permissions")
    public List<PermissionDto> permissions() { return accessService.listPermissions(); }

    @PreAuthorize("@scope.canGlobally('admin:role:write')")
    @PostMapping("/permissions")
    @ResponseStatus(HttpStatus.CREATED)
    public PermissionDto createPermission(@Valid @RequestBody PermissionRequest request) {
        return accessService.createPermission(request);
    }

    @PreAuthorize("@scope.canAnyGlobally('admin:assignment:read', 'admin:user:read')")
    @GetMapping("/assignments")
    public List<AssignmentDto> assignments(@RequestParam UUID userId,
                                           @RequestParam(defaultValue = "false") boolean includeInactive) {
        return accessService.listAssignments(userId, includeInactive);
    }

    @PreAuthorize("@scope.canAnyGlobally('admin:assignment:read', 'admin:user:read')")
    @GetMapping("/assignments/by-users")
    public Map<UUID, List<AssignmentDto>> assignmentsByUsers(@RequestParam Set<UUID> userIds) {
        return accessService.listAssignmentsByUsers(userIds);
    }

    @PreAuthorize("@scope.canGlobally('admin:assignment:write')")
    @PostMapping("/assignments")
    @ResponseStatus(HttpStatus.CREATED)
    public AssignmentDto assign(@Valid @RequestBody AssignmentRequest request, @CurrentUser UserPrincipal user) {
        return accessService.assign(request, user != null ? user.getUserId() : null);
    }

    @PreAuthorize("@scope.canGlobally('admin:assignment:write')")
    @DeleteMapping("/assignments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@PathVariable UUID id, @CurrentUser UserPrincipal user) {
        UUID actor = user != null ? user.getUserId() : null;
        accessService.revoke(id, actor, actor);
    }

    @PreAuthorize("@scope.canAnyGlobally('admin:assignment:read', 'admin:user:read')")
    @GetMapping("/sites")
    public List<SiteDto> sites(@RequestParam(required = false) ScopeType scopeType) {
        return accessService.listSites(scopeType);
    }
}

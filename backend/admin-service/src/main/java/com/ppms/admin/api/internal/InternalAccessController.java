package com.ppms.admin.api.internal;

import com.ppms.admin.service.AccessService;
import com.ppms.admin.service.EffectiveAccessService;
import com.ppms.admin.service.EffectiveAccessService.EffectiveAccess;
import com.ppms.shared.domain.ScopeType;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Set;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class InternalAccessController {

    private final EffectiveAccessService effectiveAccessService;
    private final AccessService accessService;

    @GetMapping("/internal/users/{userId}/effective-access")
    public EffectiveAccess effectiveAccess(@PathVariable("userId") UUID userId) {
        return effectiveAccessService.compute(userId);
    }

    /** Users holding an active assignment that matches every given criterion (identity-service user filters). */
    @GetMapping("/internal/assignments/user-ids")
    public Set<UUID> userIds(@RequestParam(required = false) String roleCode,
                             @RequestParam(required = false) ScopeType scopeType,
                             @RequestParam(required = false) UUID scopeId,
                             @RequestParam(required = false) String county) {
        return accessService.findUserIds(roleCode, scopeType, scopeId, county);
    }
}

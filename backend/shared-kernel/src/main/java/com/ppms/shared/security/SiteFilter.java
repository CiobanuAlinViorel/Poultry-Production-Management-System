package com.ppms.shared.security;

import java.util.Set;
import java.util.UUID;

/** Sites a caller may see for a permission: either every site ({@link #ALL}) or an explicit set of site ids. */
public record SiteFilter(boolean all, Set<UUID> ids) {

    public static final SiteFilter ALL = new SiteFilter(true, Set.of());

    public SiteFilter {
        ids = ids != null ? Set.copyOf(ids) : Set.of();
    }

    public boolean allows(UUID siteId) {
        return all || ids.contains(siteId);
    }
}

package com.ppms.shared.security;

/**
 * Permission keys ({@code module:resource:action}) seeded by admin-service (R__seed_roles_permissions.sql).
 * Controllers reference the same keys as string literals in {@code @PreAuthorize}; Java code uses these constants.
 */
public final class Permissions {

    public static final String READ = "read";

    public static final String FARM_SITE_READ = "farm:site:read";
    public static final String PARENT_FLOCK_SITE_READ = "parent-flock:site:read";
    public static final String PARENT_FLOCK_EGG_BATCH_READ = "parent-flock:egg-batch:read";
    public static final String HATCHERY_SITE_READ = "hatchery:site:read";
    public static final String SLAUGHTERHOUSE_SITE_READ = "slaughterhouse:site:read";

    private Permissions() {
    }

    public static boolean isRead(String perm) {
        return perm != null && perm.endsWith(":" + READ);
    }
}
